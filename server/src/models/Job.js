const mongoose = require('mongoose');

const jobSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    requirements: { type: String, trim: true, maxlength: 2000, default: '' },
    payAmount: { type: Number, required: true, min: 0 },
    startTime: { type: Date, required: true },
    durationHours: { type: Number, required: true, min: 1, max: 12 },
    address: { type: String, required: true, trim: true },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        required: true,
      },
      coordinates: {
        type: [Number],
        required: true,
      },
    },
    status: {
      type: String,
      enum: ['open', 'filled', 'completed', 'cancelled'],
      default: 'open',
    },
    assignedWorkerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false }
);

jobSchema.index({ location: '2dsphere' });
jobSchema.index({ ownerId: 1, createdAt: -1 });

module.exports = mongoose.model('Job', jobSchema);
