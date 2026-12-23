const mongoose = require('mongoose');

const applicationDocumentSchema = new mongoose.Schema(
  {
    applicationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Application', required: true },
    jobId: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true },
    workerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    fileName: { type: String, required: true, maxlength: 180 },
    mimeType: { type: String, required: true, enum: ['application/pdf', 'image/jpeg', 'image/png'] },
    sizeBytes: { type: Number, required: true, min: 1 },
    data: { type: Buffer, required: true, select: false },
    uploadedAt: { type: Date, required: true, default: Date.now },
  },
  { versionKey: false }
);

applicationDocumentSchema.index({ applicationId: 1, uploadedAt: 1 });

module.exports = mongoose.model('ApplicationDocument', applicationDocumentSchema);
