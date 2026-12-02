const express = require('express');
const Appointment = require('../models/Appointment');
const User = require('../models/User');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

// GET /api/dashboard - Headline metrics, breakdowns by provider & status, 8-week no-show rate
router.get('/', protect, async (req, res) => {
  try {
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];

    // Start of current week (Monday)
    const day = now.getDay();
    const diffToMon = now.getDate() - day + (day === 0 ? -6 : 1);
    const weekStart = new Date(now);
    weekStart.setDate(diffToMon);
    weekStart.setHours(0, 0, 0, 0);
    const weekStartStr = weekStart.toISOString().split('T')[0];

    const scopeFilter = { isBooked: true };
    if (req.user.role === 'provider') {
      scopeFilter.$or = [{ provider: req.user._id }, { supportingProviders: req.user._id }];
    }

    const [
      appointmentsToday,
      checkedInNow,
      noShowsThisWeek,
      confirmedUpcoming,
      statusAggregation,
      providerAggregation,
      allProviders,
    ] = await Promise.all([
      Appointment.countDocuments({ ...scopeFilter, date: todayStr, status: { $ne: 'Cancelled' } }),
      Appointment.countDocuments({ ...scopeFilter, status: 'Checked In' }),
      Appointment.countDocuments({ ...scopeFilter, status: 'No Show', date: { $gte: weekStartStr } }),
      Appointment.countDocuments({ ...scopeFilter, status: 'Confirmed', scheduledAt: { $gte: now } }),
      Appointment.aggregate([
        { $match: scopeFilter },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Appointment.aggregate([
        { $match: { ...scopeFilter, status: { $ne: 'Cancelled' } } },
        { $group: { _id: '$provider', count: { $sum: 1 } } },
      ]),
      User.find({ role: 'provider' }).select('_id name specialty'),
    ]);

    const providerMap = {};
    allProviders.forEach((p) => {
      providerMap[p._id.toString()] = p.name;
    });

    const byProvider = providerAggregation.map((item) => ({
      providerId: item._id,
      providerName: providerMap[item._id?.toString()] || 'Unknown',
      count: item.count,
    }));

    const byStatus = statusAggregation.map((item) => ({
      status: item._id,
      count: item.count,
    }));

    // 8-week no-show rate trend
    const weeklyNoShowTrend = [];
    for (let i = 7; i >= 0; i--) {
      const wStart = new Date(weekStart);
      wStart.setDate(wStart.getDate() - i * 7);
      const wEnd = new Date(wStart);
      wEnd.setDate(wEnd.getDate() + 6);

      const startStr = wStart.toISOString().split('T')[0];
      const endStr = wEnd.toISOString().split('T')[0];

      const weekAppts = await Appointment.find({
        ...scopeFilter,
        date: { $gte: startStr, $lte: endStr },
        status: { $in: ['Completed', 'No Show', 'Confirmed', 'Checked In'] },
      }).select('status');

      const totalRelevant = weekAppts.length;
      const noShowCount = weekAppts.filter((a) => a.status === 'No Show').length;
      const rate = totalRelevant > 0 ? Number(((noShowCount / totalRelevant) * 100).toFixed(1)) : 0;

      weeklyNoShowTrend.push({
        weekLabel: startStr.slice(5),
        startDate: startStr,
        total: totalRelevant,
        noShows: noShowCount,
        noShowRate: rate,
      });
    }

    res.json({
      headlines: {
        appointmentsToday,
        checkedInNow,
        noShowsThisWeek,
        confirmedUpcoming,
      },
      byProvider,
      byStatus,
      weeklyNoShowTrend,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;
