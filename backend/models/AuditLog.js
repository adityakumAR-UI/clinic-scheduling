const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema(
  {
    appointment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Appointment',
      required: true,
      index: true,
    },
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    actionType: {
      type: String,
      enum: [
        'SLOT_CREATED',
        'BOOKED',
        'STATUS_CHANGED',
        'PROVIDER_REASSIGNED',
        'SUPPORTING_PROVIDER_ADDED',
        'SUPPORTING_PROVIDER_REMOVED',
        'CANCELLED',
        'NOTE_ADDED',
        'NOTE_EDITED',
        'SLOT_ARCHIVED',
        'SLOT_RESTORED',
      ],
      required: true,
    },
    oldValue: { type: String, default: '' },
    newValue: { type: String, default: '' },
    details: { type: String, default: '' },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

auditLogSchema.pre(['updateOne', 'findOneAndUpdate', 'deleteOne', 'findOneAndDelete', 'deleteMany'], function () {
  throw new Error('AuditLog entries are immutable and cannot be modified or deleted.');
});

module.exports = mongoose.model('AuditLog', auditLogSchema);
