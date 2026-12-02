const express = require('express');
const VisitNote = require('../models/VisitNote');
const Appointment = require('../models/Appointment');
const AuditLog = require('../models/AuditLog');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

// POST /api/notes/:appointmentId - Add visit note (Providers only)
router.post('/:appointmentId', protect, async (req, res) => {
  try {
    if (req.user.role !== 'provider') {
      return res.status(403).json({ message: 'Only providers can write visit notes.' });
    }

    const appt = await Appointment.findById(req.params.appointmentId);
    if (!appt || !appt.isBooked) {
      return res.status(404).json({ message: 'Appointment not found' });
    }

    const isPrimary = appt.provider.toString() === req.user._id.toString();
    const isSupporting = appt.supportingProviders.some((p) => p.toString() === req.user._id.toString());
    if (!isPrimary && !isSupporting) {
      return res.status(403).json({ message: 'You are not assigned to this appointment.' });
    }

    const { content } = req.body;
    if (!content || !content.trim()) {
      return res.status(400).json({ message: 'Visit note content is required.' });
    }

    const note = await VisitNote.create({
      appointment: appt._id,
      author: req.user._id,
      content: content.trim(),
    });

    await AuditLog.create({
      appointment: appt._id,
      actor: req.user._id,
      actionType: 'NOTE_ADDED',
      newValue: content.trim().slice(0, 80),
      details: `Visit note added by ${req.user.name}`,
    });

    const populated = await VisitNote.findById(note._id).populate('author', 'name role specialty');
    res.status(201).json(populated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// PATCH /api/notes/:noteId - Edit visit note (Only original author)
router.patch('/:noteId', protect, async (req, res) => {
  try {
    const note = await VisitNote.findById(req.params.noteId);
    if (!note) return res.status(404).json({ message: 'Visit note not found' });

    if (note.author.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'You can only edit visit notes that you wrote.' });
    }

    const { content } = req.body;
    if (!content || !content.trim()) {
      return res.status(400).json({ message: 'Note content cannot be empty.' });
    }

    const oldSnippet = note.content.slice(0, 60);
    note.content = content.trim();
    await note.save();

    await AuditLog.create({
      appointment: note.appointment,
      actor: req.user._id,
      actionType: 'NOTE_EDITED',
      oldValue: oldSnippet,
      newValue: note.content.slice(0, 60),
      details: `Visit note edited by ${req.user.name}`,
    });

    const populated = await VisitNote.findById(note._id).populate('author', 'name role specialty');
    res.json(populated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;
