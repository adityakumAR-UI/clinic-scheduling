const express = require('express');
const Appointment = require('../models/Appointment');
const AuditLog = require('../models/AuditLog');
const VisitNote = require('../models/VisitNote');
const { protect, requireFrontDesk } = require('../middleware/authMiddleware');

const router = express.Router();

// GET /api/appointments - Server-side search, filter, sort, pagination
router.get('/', protect, async (req, res) => {
  try {
    const {
      search = '',
      provider = '',
      status = '',
      startDate = '',
      endDate = '',
      sortBy = 'dateTime',
      sortOrder = 'asc',
      page = 1,
      limit = 10,
    } = req.query;

    const filter = { isBooked: true };

    if (req.user.role === 'provider') {
      filter.$or = [{ provider: req.user._id }, { supportingProviders: req.user._id }];
    } else if (provider) {
      filter.$or = [{ provider }, { supportingProviders: provider }];
    }

    if (search.trim()) {
      filter.patientName = { $regex: search.trim(), $options: 'i' };
    }

    if (status) {
      filter.status = status;
    }

    if (startDate || endDate) {
      filter.date = {};
      if (startDate) filter.date.$gte = startDate;
      if (endDate) filter.date.$lte = endDate;
    }

    const dir = sortOrder === 'desc' ? -1 : 1;
    let sortObj = { date: dir, startTime: dir };
    if (sortBy === 'status') sortObj = { status: dir, date: 1, startTime: 1 };
    if (sortBy === 'provider') sortObj = { provider: dir, date: 1, startTime: 1 };

    const pageNum = Math.max(1, parseInt(page, 10));
    const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10)));
    const skip = (pageNum - 1) * limitNum;

    const [total, appointments] = await Promise.all([
      Appointment.countDocuments(filter),
      Appointment.find(filter)
        .populate('provider', 'name email specialty')
        .populate('supportingProviders', 'name email specialty')
        .sort(sortObj)
        .skip(skip)
        .limit(limitNum),
    ]);

    res.json({
      appointments,
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET /api/appointments/alerts - Unconfirmed appointments within 24h (reappears at 1h)
router.get('/alerts', protect, requireFrontDesk, async (req, res) => {
  try {
    const now = new Date();
    const in24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    const candidates = await Appointment.find({
      isBooked: true,
      isArchived: false,
      status: 'Requested',
      scheduledAt: { $lte: in24Hours, $gte: new Date(now.getTime() - 2 * 60 * 60 * 1000) },
    })
      .populate('provider', 'name specialty')
      .sort({ scheduledAt: 1 });

    const activeAlerts = candidates.filter((appt) => {
      const msUntilStart = new Date(appt.scheduledAt).getTime() - now.getTime();
      const withinOneHour = msUntilStart <= 60 * 60 * 1000;
      if (withinOneHour) return true;
      return !appt.alertDismissedAt;
    });

    res.json({
      count: activeAlerts.length,
      alerts: activeAlerts,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST /api/appointments/:id/dismiss-alert
router.post('/:id/dismiss-alert', protect, requireFrontDesk, async (req, res) => {
  try {
    const appt = await Appointment.findById(req.params.id);
    if (!appt) return res.status(404).json({ message: 'Appointment not found' });

    appt.alertDismissedAt = new Date();
    appt.alertDismissedBy = req.user._id;
    await appt.save();

    res.json({ message: 'Alert dismissed', appointment: appt });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET /api/appointments/:id
router.get('/:id', protect, async (req, res) => {
  try {
    const appt = await Appointment.findById(req.params.id)
      .populate('provider', 'name email specialty')
      .populate('supportingProviders', 'name email specialty');

    if (!appt) return res.status(404).json({ message: 'Appointment not found' });

    if (req.user.role === 'provider') {
      const isPrimary = appt.provider._id.toString() === req.user._id.toString();
      const isSupporting = appt.supportingProviders.some((p) => p._id.toString() === req.user._id.toString());
      if (!isPrimary && !isSupporting) {
        return res.status(403).json({ message: 'Access denied to this appointment.' });
      }
    }

    const [notes, timeline] = await Promise.all([
      VisitNote.find({ appointment: appt._id })
        .populate('author', 'name role specialty')
        .sort({ createdAt: 1 }),
      AuditLog.find({ appointment: appt._id })
        .populate('actor', 'name role')
        .sort({ createdAt: 1 }),
    ]);

    res.json({ appointment: appt, notes, timeline });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST /api/appointments/:slotId/book
router.post('/:slotId/book', protect, async (req, res) => {
  try {
    const slot = await Appointment.findById(req.params.slotId);
    if (!slot) return res.status(404).json({ message: 'Slot not found' });
    if (slot.isArchived) return res.status(400).json({ message: 'Cannot book an archived slot' });
    if (slot.isBooked) return res.status(400).json({ message: 'This slot is already booked' });

    if (req.user.role === 'provider' && slot.provider.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Providers can only book onto their own slots.' });
    }

    const { patientName, patientPhone, reasonForVisit } = req.body;
    if (!patientName || !patientName.trim()) {
      return res.status(400).json({ message: 'Patient name is required' });
    }

    slot.isBooked = true;
    slot.status = 'Requested';
    slot.patientName = patientName.trim();
    slot.patientPhone = patientPhone || '';
    slot.reasonForVisit = reasonForVisit || '';
    await slot.save();

    await AuditLog.create({
      appointment: slot._id,
      actor: req.user._id,
      actionType: 'BOOKED',
      oldValue: 'Open',
      newValue: 'Requested',
      details: `Booked for patient ${slot.patientName}`,
    });

    const populated = await Appointment.findById(slot._id).populate('provider', 'name email specialty');
    res.json(populated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// PATCH /api/appointments/:id/status
router.patch('/:id/status', protect, async (req, res) => {
  try {
    const { status: nextStatus, cancellationReason } = req.body;
    const appt = await Appointment.findById(req.params.id);
    if (!appt || !appt.isBooked) {
      return res.status(404).json({ message: 'Booked appointment not found' });
    }

    if (req.user.role === 'provider') {
      const isPrimary = appt.provider.toString() === req.user._id.toString();
      const isSupporting = appt.supportingProviders.some((p) => p.toString() === req.user._id.toString());
      if (!isPrimary && !isSupporting) {
        return res.status(403).json({ message: 'Providers can only update their own appointments.' });
      }
      if (nextStatus === 'Confirmed' || nextStatus === 'Cancelled') {
        return res.status(403).json({ message: 'Only front-desk staff can confirm or cancel appointments.' });
      }
    }

    const currentStatus = appt.status;
    const allowedForward = {
      Requested: ['Confirmed'],
      Confirmed: ['Checked In', 'No Show'],
      'Checked In': ['Completed'],
      Completed: [],
      'No Show': [],
      Cancelled: [],
    };

    if (nextStatus === 'Cancelled') {
      if (['Checked In', 'Completed', 'No Show', 'Cancelled'].includes(currentStatus)) {
        return res.status(400).json({
          message: `Cannot cancel an appointment once it is "${currentStatus}". Cancellation is only permitted before check-in.`,
        });
      }
      if (!cancellationReason || !cancellationReason.trim()) {
        return res.status(400).json({ message: 'A cancellation reason is required.' });
      }

      appt.status = 'Cancelled';
      appt.cancellationReason = cancellationReason.trim();
      await appt.save();

      await AuditLog.create({
        appointment: appt._id,
        actor: req.user._id,
        actionType: 'CANCELLED',
        oldValue: currentStatus,
        newValue: 'Cancelled',
        details: `Reason: ${appt.cancellationReason}`,
      });

      return res.json(appt);
    }

    if (!allowedForward[currentStatus] || !allowedForward[currentStatus].includes(nextStatus)) {
      return res.status(400).json({
        message: `Illegal status transition from "${currentStatus}" to "${nextStatus}". Valid path is Requested -> Confirmed -> Checked In -> Completed (or Confirmed -> No Show after scheduled time).`,
      });
    }

    if (nextStatus === 'No Show') {
      if (new Date() <= new Date(appt.scheduledAt)) {
        return res.status(400).json({
          message: 'An appointment can only be marked as No Show after its scheduled time has passed.',
        });
      }
    }

    appt.status = nextStatus;
    await appt.save();

    await AuditLog.create({
      appointment: appt._id,
      actor: req.user._id,
      actionType: 'STATUS_CHANGED',
      oldValue: currentStatus,
      newValue: nextStatus,
      details: `Status updated from ${currentStatus} to ${nextStatus}`,
    });

    res.json(appt);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// PATCH /api/appointments/:id/reassign
router.patch('/:id/reassign', protect, requireFrontDesk, async (req, res) => {
  try {
    const { newProviderId } = req.body;
    const appt = await Appointment.findById(req.params.id).populate('provider', 'name');
    if (!appt) return res.status(404).json({ message: 'Appointment not found' });

    const oldProviderName = appt.provider.name;
    appt.provider = newProviderId;
    appt.supportingProviders = appt.supportingProviders.filter((id) => id.toString() !== newProviderId);
    await appt.save();

    const updated = await Appointment.findById(appt._id)
      .populate('provider', 'name email specialty')
      .populate('supportingProviders', 'name email specialty');

    await AuditLog.create({
      appointment: appt._id,
      actor: req.user._id,
      actionType: 'PROVIDER_REASSIGNED',
      oldValue: oldProviderName,
      newValue: updated.provider.name,
      details: `Reassigned primary provider from ${oldProviderName} to ${updated.provider.name}`,
    });

    res.json(updated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST /api/appointments/:id/supporting-providers
router.post('/:id/supporting-providers', protect, async (req, res) => {
  try {
    const { providerId } = req.body;
    const appt = await Appointment.findById(req.params.id);
    if (!appt) return res.status(404).json({ message: 'Appointment not found' });

    if (req.user.role === 'provider' && appt.provider.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Only front-desk or the primary scheduling provider can modify the care team.' });
    }

    if (appt.provider.toString() === providerId) {
      return res.status(400).json({ message: 'Provider is already the primary scheduling provider.' });
    }

    if (!appt.supportingProviders.some((id) => id.toString() === providerId)) {
      appt.supportingProviders.push(providerId);
      await appt.save();

      const updated = await Appointment.findById(appt._id)
        .populate('provider', 'name email specialty')
        .populate('supportingProviders', 'name email specialty');

      const addedProv = updated.supportingProviders.find((p) => p._id.toString() === providerId);
      await AuditLog.create({
        appointment: appt._id,
        actor: req.user._id,
        actionType: 'SUPPORTING_PROVIDER_ADDED',
        newValue: addedProv?.name || providerId,
        details: `Added ${addedProv?.name || providerId} as supporting provider`,
      });

      return res.json(updated);
    }

    res.status(400).json({ message: 'Provider is already in supporting care team.' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// DELETE /api/appointments/:id/supporting-providers/:providerId
router.delete('/:id/supporting-providers/:providerId', protect, async (req, res) => {
  try {
    const { id, providerId } = req.params;
    const appt = await Appointment.findById(id).populate('supportingProviders', 'name');
    if (!appt) return res.status(404).json({ message: 'Appointment not found' });

    if (req.user.role === 'provider' && appt.provider.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Only front-desk or the primary scheduling provider can modify the care team.' });
    }

    const removedProv = appt.supportingProviders.find((p) => p._id.toString() === providerId);
    if (!removedProv) {
      return res.status(404).json({ message: 'Supporting provider not found on this appointment.' });
    }

    appt.supportingProviders = appt.supportingProviders.filter((p) => p._id.toString() !== providerId);
    await appt.save();

    await AuditLog.create({
      appointment: appt._id,
      actor: req.user._id,
      actionType: 'SUPPORTING_PROVIDER_REMOVED',
      oldValue: removedProv.name,
      details: `Removed ${removedProv.name} from supporting care team`,
    });

    const updated = await Appointment.findById(appt._id)
      .populate('provider', 'name email specialty')
      .populate('supportingProviders', 'name email specialty');

    res.json(updated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;