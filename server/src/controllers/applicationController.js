const { z } = require('zod');
const Application = require('../models/Application');
const ApplicationDocument = require('../models/ApplicationDocument');
const Job = require('../models/Job');
const User = require('../models/User');
const { HttpError, parseOrThrow } = require('../httpError');
const { overlaps } = require('../lib/overlap');
const { presentUser, presentJob } = require('../lib/present');
const { loadJob, assertOwner } = require('./jobController');

const MAX_DOCUMENT_BYTES = 4 * 1024 * 1024;
const MAX_DOCUMENTS = 3;
const documentSchema = z.object({
  fileName: z.string().trim().min(1).max(180),
  mimeType: z.enum(['application/pdf', 'image/jpeg', 'image/png']),
  data: z.string().min(1).max(5_600_000).regex(/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/),
});
const applySchema = z.object({
  documents: z.array(documentSchema).max(MAX_DOCUMENTS).optional().default([]),
});

function looksLikeMimeType(data, mimeType) {
  if (mimeType === 'application/pdf') return data.subarray(0, 5).toString() === '%PDF-';
  if (mimeType === 'image/png') return data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  return mimeType === 'image/jpeg' && data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff;
}

function prepareDocuments(documents) {
  return documents.map((document) => {
    const data = Buffer.from(document.data, 'base64');
    if (data.length === 0 || data.length > MAX_DOCUMENT_BYTES || !looksLikeMimeType(data, document.mimeType)) {
      throw new HttpError(400, 'Upload a valid PDF, JPG, or PNG file up to 4 MB');
    }
    const fileName = document.fileName.split(/[\\/]/).pop().replace(/[^A-Za-z0-9._() -]/g, '_').slice(0, 180) || 'document';
    return { fileName, mimeType: document.mimeType, sizeBytes: data.length, data };
  });
}

function presentDocument(document) {
  return {
    _id: document._id,
    fileName: document.fileName,
    mimeType: document.mimeType,
    sizeBytes: document.sizeBytes,
    uploadedAt: document.uploadedAt,
  };
}

async function documentsByApplication(applications) {
  if (applications.length === 0) return new Map();
  const documents = await ApplicationDocument.find({
    applicationId: { $in: applications.map((application) => application._id) },
  }).select('applicationId fileName mimeType sizeBytes uploadedAt').sort({ uploadedAt: 1, _id: 1 });
  const byApplication = new Map();
  for (const document of documents) {
    const key = String(document.applicationId);
    if (!byApplication.has(key)) byApplication.set(key, []);
    byApplication.get(key).push(presentDocument(document));
  }
  return byApplication;
}

function presentApplication(application, worker, { includePhone, documents = [] }) {
  return {
    _id: application._id,
    jobId: application.jobId,
    workerId: application.workerId,
    status: application.status,
    appliedAt: application.appliedAt,
    documents,
    worker: worker ? presentUser(worker, { includePhone }) : undefined,
  };
}

async function earliestPending(jobId) {
  return Application.findOne({ jobId, status: 'pending' }).sort({ appliedAt: 1, _id: 1 });
}

async function apply(req, res) {
  const job = await loadJob(req.params.id);
  if (job.status !== 'open' || job.startTime <= new Date()) {
    throw new HttpError(409, 'You can apply only to an open job that has not started');
  }
  const input = parseOrThrow(applySchema, req.body || {});
  const documents = prepareDocuments(input.documents);
  let application;
  try {
    application = await Application.create({
      jobId: job._id,
      workerId: req.user._id,
      status: 'pending',
      appliedAt: new Date(),
    });
    let savedDocuments = [];
    if (documents.length > 0) {
      savedDocuments = await ApplicationDocument.insertMany(
        documents.map((document) => ({
          ...document,
          applicationId: application._id,
          jobId: job._id,
          workerId: req.user._id,
        }))
      );
    }
    res.status(201).json(
      presentApplication(application, req.user, {
        includePhone: false,
        documents: savedDocuments.map(presentDocument),
      })
    );
  } catch (err) {
    if (application) {
      await ApplicationDocument.deleteMany({ applicationId: application._id });
      await Application.deleteOne({ _id: application._id });
    }
    if (err.code === 11000) throw new HttpError(409, 'You have already applied to this job');
    throw err;
  }
}

async function listForJob(req, res) {
  const job = await loadJob(req.params.id);
  assertOwner(job, req.user);
  const applications = await Application.find({ jobId: job._id }).sort({ appliedAt: 1, _id: 1 });
  const documents = await documentsByApplication(applications);
  const workers = await User.find({ _id: { $in: applications.map((item) => item.workerId) } });
  const workerById = new Map(workers.map((worker) => [String(worker._id), worker]));
  res.json(
    applications.map((application) =>
      presentApplication(application, workerById.get(String(application.workerId)), {
        includePhone: application.status === 'approved',
        documents: documents.get(String(application._id)) || [],
      })
    )
  );
}

async function mine(req, res) {
  const applications = await Application.find({ workerId: req.user._id }).sort({ appliedAt: -1 });
  const documents = await documentsByApplication(applications);
  const jobs = await Job.find({ _id: { $in: applications.map((item) => item.jobId) } });
  const owners = await User.find({ _id: { $in: jobs.map((job) => job.ownerId) } });
  const jobById = new Map(jobs.map((job) => [String(job._id), job]));
  const ownerById = new Map(owners.map((owner) => [String(owner._id), owner]));
  res.json(
    applications.map((application) => {
      const job = jobById.get(String(application.jobId));
      const owner = job ? ownerById.get(String(job.ownerId)) : null;
      const sharePhone = application.status === 'approved';
      return {
        ...presentApplication(application, null, {
          includePhone: false,
          documents: documents.get(String(application._id)) || [],
        }),
        job: job
          ? presentJob(job, {
              owner: presentUser(owner, { includePhone: sharePhone }),
            })
          : null,
      };
    })
  );
}

async function downloadDocument(req, res) {
  if (!z.string().regex(/^[a-f\d]{24}$/i).safeParse(req.params.id).success ||
      !z.string().regex(/^[a-f\d]{24}$/i).safeParse(req.params.documentId).success) {
    throw new HttpError(404, 'Document not found');
  }
  const application = await Application.findById(req.params.id);
  if (!application) throw new HttpError(404, 'Document not found');
  const job = await Job.findById(application.jobId).select('ownerId');
  if (!job) throw new HttpError(404, 'Job not found');
  const isWorker = String(application.workerId) === String(req.user._id);
  const isOwner = String(job.ownerId) === String(req.user._id);
  if (!isWorker && !isOwner) throw new HttpError(403, 'Forbidden');

  const document = await ApplicationDocument.findOne({
    _id: req.params.documentId,
    applicationId: application._id,
  }).select('+data');
  if (!document) throw new HttpError(404, 'Document not found');
  const safeName = document.fileName.replace(/[^A-Za-z0-9._()-]/g, '_') || 'document';
  res.set({
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Type': document.mimeType,
    'Content-Disposition': `attachment; filename="${safeName}"`,
    'Content-Length': String(document.sizeBytes),
  });
  res.send(document.data);
}

async function approve(req, res) {
  const application = await loadPendingForOwner(req);
  const job = application.job;
  if (job.status !== 'open') throw new HttpError(409, 'Only an open job can be approved');
  if (job.startTime <= new Date()) throw new HttpError(409, 'This job has expired and cannot be approved');

  const earliest = await earliestPending(job._id);
  if (!earliest || String(earliest._id) !== String(application._id)) {
    throw new HttpError(409, 'Only the earliest pending application can be approved');
  }

  const assigned = await Job.find({
    assignedWorkerId: application.workerId,
    status: { $in: ['filled', 'completed'] },
  });
  if (assigned.some((other) => overlaps(other, job))) {
    throw new HttpError(409, 'This worker already has a job at that time');
  }

  const updatedJob = await Job.findOneAndUpdate(
    { _id: job._id, status: 'open', startTime: { $gt: new Date() } },
    { $set: { status: 'filled', assignedWorkerId: application.workerId } },
    { new: true }
  );
  if (!updatedJob) throw new HttpError(409, 'This job can no longer be approved');

  const approved = await Application.findOneAndUpdate(
    { _id: application._id, status: 'pending' },
    { $set: { status: 'approved' } },
    { new: true }
  );
  if (!approved) {
    await Job.updateOne(
      { _id: job._id, status: 'filled', assignedWorkerId: application.workerId },
      { $set: { status: 'open', assignedWorkerId: null } }
    );
    throw new HttpError(409, 'This application is no longer pending');
  }

  await Application.updateMany(
    { jobId: job._id, status: 'pending', _id: { $ne: application._id } },
    { $set: { status: 'rejected' } }
  );

  const worker = await User.findById(application.workerId);
  res.json({
    job: updatedJob,
    application: presentApplication(approved, worker, { includePhone: true }),
  });
}

async function reject(req, res) {
  const application = await loadPendingForOwner(req);
  const job = application.job;
  if (job.status !== 'open') throw new HttpError(409, 'Only an open job can be updated');

  const earliest = await earliestPending(job._id);
  if (!earliest || String(earliest._id) !== String(application._id)) {
    throw new HttpError(409, 'Only the earliest pending application can be rejected');
  }

  const updated = await Application.findOneAndUpdate(
    { _id: application._id, status: 'pending' },
    { $set: { status: 'rejected' } },
    { new: true }
  );
  if (!updated) throw new HttpError(409, 'This application is no longer pending');

  const stillFilledByThisWorker = await Job.exists({
    _id: job._id,
    status: 'filled',
    assignedWorkerId: application.workerId,
  });
  if (stillFilledByThisWorker) {
    await Application.updateOne({ _id: updated._id }, { $set: { status: 'approved' } });
    throw new HttpError(409, 'This application was just approved');
  }

  const worker = await User.findById(application.workerId);
  res.json(presentApplication(updated, worker, { includePhone: false }));
}

async function withdraw(req, res) {
  if (!z.string().regex(/^[a-f\d]{24}$/i).safeParse(req.params.id).success) {
    throw new HttpError(404, 'Application not found');
  }
  const application = await Application.findById(req.params.id);
  if (!application) throw new HttpError(404, 'Application not found');
  if (String(application.workerId) !== String(req.user._id)) {
    throw new HttpError(403, 'Forbidden');
  }
  const updated = await Application.findOneAndUpdate(
    { _id: application._id, workerId: req.user._id, status: 'pending' },
    { $set: { status: 'withdrawn' } },
    { new: true }
  );
  if (!updated) throw new HttpError(409, 'Only a pending application can be withdrawn');
  res.json(presentApplication(updated, req.user, { includePhone: false }));
}

async function loadPendingForOwner(req) {
  if (!z.string().regex(/^[a-f\d]{24}$/i).safeParse(req.params.id).success) {
    throw new HttpError(404, 'Application not found');
  }
  const application = await Application.findById(req.params.id);
  if (!application) throw new HttpError(404, 'Application not found');
  const job = await Job.findById(application.jobId);
  if (!job) throw new HttpError(404, 'Job not found');
  assertOwner(job, req.user);
  if (application.status !== 'pending') {
    throw new HttpError(409, 'This application is no longer pending');
  }
  application.job = job;
  return application;
}

module.exports = { apply, listForJob, mine, downloadDocument, approve, reject, withdraw };
