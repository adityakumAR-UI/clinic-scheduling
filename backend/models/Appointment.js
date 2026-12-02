const mongoose = require('mongoose');

const appointmentSchema = new mongoose.Schema(
  {
    provider: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    supportingProviders: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    date: {
      type: String,
      required: true,
      index: true,
    },
    startTime: {
      type: String,
      required: true,
    },
    durationMinutes: {
      type: Number,
      required: true,
      min: 5,
    },
    scheduledAt: {
      type: Date,
      required: true,
      index: true,
    },
    isArchived: {
      type: Boolean,
      default: false,
      index: true,
    },
    isBooked: {
      type: Boolean,
      default: false,
      index: true,
    },
    patientName: {
      type: String,
      trim: true,
      default: '',
    },
    patientPhone: {
      type: String,
      trim: true,
      default: '',
    },
    reasonForVisit: {
      type: String,
      trim: true,
      default: '',
    },
    status: {
      type: String,
      enum: ['Open', 'Requested', 'Confirmed', 'Checked In', 'Completed', 'No Show', 'Cancelled'],
      default: 'Open',
      index: true,
    },
    cancellationReason: {
      type: String,
      default: '',
    },
    alertDismissedAt: {
      type: Date,
      default: null,
    },
    alertDismissedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

appointmentSchema.index({ provider: 1, date: 1, startTime: 1 });
appointmentSchema.index({ patientName: 'text' });

module.exports = mongoose.model('Appointment', appointmentSchema);
