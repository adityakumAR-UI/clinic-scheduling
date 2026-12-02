const express = require('express');
const Appointment = require('../models/Appointment');
const AuditLog = require('../models/AuditLog');
const { protect, requireFrontDesk } = require('../middleware/authMiddleware');

const router = express.Router();

function buildScheduledAt(dateStr, timeStr) {
  return new Date(`${dateStr}T${timeStr}:00`);
}

function hasTimeOverlap(startA, durA, startB, durB) {
  const [hA, mA] = startA.split(':').map(Number);
  const [hB, mB] = startB.split(':').map(Number);
  const sA = hA * 60 + mA;
  const eA = sA + Number(durA);
  const sB = hB * 60 + mB;
  const eB = sB + Number(durB);
  return sA < eB && sB < eA;
}

// GET /api/slots - List slots for a date / provider (includes archived if requested)
router.get('/', protect, async (req, res) => {
  try {
    const { date, provider, includeArchived } = req.query;
    const filter = {};

    if (req.user.role === 'provider') {
      filter.$or = [{ provider: req.user._id }, { supportingProviders: req.user._id }];
    } else if (provider) {
      filter.provider = provider;
    }

    if (date) filter.date = date;
    if (includeArchived !== 'true') {
      filter.isArchived = false;
    }

    const slots = await Appointment.find(filter)
      .populate('provider', 'name email specialty')
      .populate('supportingProviders', 'name email specialty')
      .sort({ date: 1, startTime: 1 });

    res.json(slots);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST /api/slots - Create single availability slot
router.post('/', protect, async (req, res) => {
  try {
    const { provider, date, startTime, durationMinutes } = req.body;
    const targetProvider = req.user.role === 'provider' ? req.user._id.toString() : provider;

    if (req.user.role === 'provider' && provider && provider !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Providers can only create slots for themselves.' });
    }

    if (!targetProvider || !date || !startTime || !durationMinutes) {
      return res.status(400).json({ message: 'Provider, date, startTime, and durationMinutes are required.' });
    }

    const existing = await Appointment.find({
      provider: targetProvider,
      date,
      isArchived: false,
      status: { $ne: 'Cancelled' },
    });

    const conflict = existing.find((s) => hasTimeOverlap(startTime, durationMinutes, s.startTime, s.durationMinutes));
    if (conflict) {
      return res.status(409).json({
        message: `Slot collides with an existing ${conflict.isBooked ? 'booking' : 'slot'} at ${conflict.startTime} (${conflict.durationMinutes} mins).`,
      });
    }

    const slot = await Appointment.create({
      provider: targetProvider,
      date,
      startTime,
      durationMinutes: Number(durationMinutes),
      scheduledAt: buildScheduledAt(date, startTime),
      isBooked: false,
      status: 'Open',
    });

    await AuditLog.create({
      appointment: slot._id,
      actor: req.user._id,
      actionType: 'SLOT_CREATED',
      newValue: `${date} ${startTime} (${durationMinutes}m)`,
      details: 'Availability slot created',
    });

    const populated = await Appointment.findById(slot._id).populate('provider', 'name email specialty');
    res.status(201).json(populated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// PATCH /api/slots/:id - Edit unbooked slot
router.patch('/:id', protect, async (req, res) => {
  try {
    const slot = await Appointment.findById(req.params.id);
    if (!slot) return res.status(404).json({ message: 'Slot not found' });

    if (req.user.role === 'provider' && slot.provider.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Providers can only edit their own slots.' });
    }

    if (slot.isBooked) {
      return res.status(400).json({ message: 'Cannot edit slot timing after a patient has booked it.' });
    }

    const newDate = req.body.date || slot.date;
    const newStart = req.body.startTime || slot.startTime;
    const newDur = req.body.durationMinutes ? Number(req.body.durationMinutes) : slot.durationMinutes;

    const existing = await Appointment.find({
      _id: { $ne: slot._id },
      provider: slot.provider,
      date: newDate,
      isArchived: false,
      status: { $ne: 'Cancelled' },
    });

    const conflict = existing.find((s) => hasTimeOverlap(newStart, newDur, s.startTime, s.durationMinutes));
    if (conflict) {
      return res.status(409).json({ message: `Collides with existing slot at ${conflict.startTime}` });
    }

    slot.date = newDate;
    slot.startTime = newStart;
    slot.durationMinutes = newDur;
    slot.scheduledAt = buildScheduledAt(newDate, newStart);
    await slot.save();

    const populated = await Appointment.findById(slot._id).populate('provider', 'name email specialty');
    res.json(populated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// PATCH /api/slots/:id/archive - Archive or restore slot without destroying history
router.patch('/:id/archive', protect, async (req, res) => {
  try {
    const slot = await Appointment.findById(req.params.id);
    if (!slot) return res.status(404).json({ message: 'Slot not found' });

    if (req.user.role === 'provider' && slot.provider.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Providers can only archive/restore their own slots.' });
    }

    const targetArchived = typeof req.body.isArchived === 'boolean' ? req.body.isArchived : !slot.isArchived;
    slot.isArchived = targetArchived;
    await slot.save();

    await AuditLog.create({
      appointment: slot._id,
      actor: req.user._id,
      actionType: targetArchived ? 'SLOT_ARCHIVED' : 'SLOT_RESTORED',
      oldValue: String(!targetArchived),
      newValue: String(targetArchived),
      details: targetArchived ? 'Slot archived from active schedule' : 'Slot restored to active schedule',
    });

    res.json(slot);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST /api/slots/bulk - Recurring bulk availability generation (Front desk only)
router.post('/bulk', protect, requireFrontDesk, async (req, res) => {
  try {
    const { provider, startDate, endDate, daysOfWeek, timeBlocks } = req.body;
    // daysOfWeek: array of numbers 0-6 (0=Sun..6=Sat), timeBlocks: [{ startTime: '09:00', durationMinutes: 30 }]
    if (!provider || !startDate || !endDate || !Array.isArray(daysOfWeek) || !Array.isArray(timeBlocks)) {
      return res.status(400).json({ message: 'provider, startDate, endDate, daysOfWeek, and timeBlocks are required.' });
    }

    const created = [];
    const skipped = [];

    const current = new Date(`${startDate}T00:00:00`);
    const end = new Date(`${endDate}T00:00:00`);

    while (current <= end) {
      const dayNum = current.getDay();
      if (daysOfWeek.includes(dayNum)) {
        const dateStr = current.toISOString().split('T')[0];
        const daySlots = await Appointment.find({
          provider,
          date: dateStr,
          isArchived: false,
          status: { $ne: 'Cancelled' },
        });

        for (const block of timeBlocks) {
          const conflict = daySlots.find((s) =>
            hasTimeOverlap(block.startTime, block.durationMinutes, s.startTime, s.durationMinutes)
          );

          if (conflict) {
            skipped.push({
              date: dateStr,
              startTime: block.startTime,
              durationMinutes: block.durationMinutes,
              reason: `Collides with ${conflict.isBooked ? `booking (${conflict.patientName})` : 'slot'} at ${conflict.startTime}`,
            });
          } else {
            const newSlot = await Appointment.create({
              provider,
              date: dateStr,
              startTime: block.startTime,
              durationMinutes: Number(block.durationMinutes),
              scheduledAt: buildScheduledAt(dateStr, block.startTime),
              isBooked: false,
              status: 'Open',
            });
            daySlots.push(newSlot);
            created.push({
              _id: newSlot._id,
              date: dateStr,
              startTime: block.startTime,
              durationMinutes: block.durationMinutes,
            });
            await AuditLog.create({
              appointment: newSlot._id,
              actor: req.user._id,
              actionType: 'SLOT_CREATED',
              newValue: `${dateStr} ${block.startTime} (${block.durationMinutes}m)`,
              details: 'Created via bulk availability generator',
            });
          }
        }
      }
      current.setDate(current.getDate() + 1);
    }

    res.status(201).json({
      createdCount: created.length,
      skippedCount: skipped.length,
      created,
      skipped,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET /api/slots/export/csv?date=YYYY-MM-DD - Export single day's schedule as CSV
router.get('/export/csv', protect, async (req, res) => {
  try {
    const { date } = req.query;
    if (!date) return res.status(400).json({ message: 'date query parameter (YYYY-MM-DD) is required' });

    const filter = { date, isArchived: false };
    if (req.user.role === 'provider') {
      filter.$or = [{ provider: req.user._id }, { supportingProviders: req.user._id }];
    }

    const items = await Appointment.find(filter)
      .populate('provider', 'name')
      .populate('supportingProviders', 'name')
      .sort({ startTime: 1 });

    const headers = ['Date', 'Start Time', 'Duration (mins)', 'Provider', 'Supporting Providers', 'Status', 'Patient Name', 'Patient Phone', 'Reason'];
    const escapeCsv = (val) => `"${String(val || '').replace(/"/g, '""')}"`;

    const rows = items.map((item) => [
      item.date,
      item.startTime,
      item.durationMinutes,
      item.provider?.name || '',
      (item.supportingProviders || []).map((p) => p.name).join('; '),
      item.status,
      item.patientName,
      item.patientPhone,
      item.reasonForVisit,
    ].map(escapeCsv).join(','));

    const csv = [headers.join(','), ...rows].join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="schedule-${date}.csv"`);
    res.send(csv);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;
