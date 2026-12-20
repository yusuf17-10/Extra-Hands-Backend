const { z } = require('zod');
const Application = require('../models/Application');
const Job = require('../models/Job');
const User = require('../models/User');
const { HttpError } = require('../httpError');
const { overlaps } = require('../lib/overlap');
const { presentUser, presentJob } = require('../lib/present');
const { loadJob, assertOwner } = require('./jobController');

function presentApplication(application, worker, { includePhone }) {
  return {
    _id: application._id,
    jobId: application.jobId,
    workerId: application.workerId,
    status: application.status,
    appliedAt: application.appliedAt,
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
  try {
    const application = await Application.create({
      jobId: job._id,
      workerId: req.user._id,
      status: 'pending',
      appliedAt: new Date(),
    });
    res.status(201).json(presentApplication(application, req.user, { includePhone: false }));
  } catch (err) {
    if (err.code === 11000) throw new HttpError(409, 'You have already applied to this job');
    throw err;
  }
}

async function listForJob(req, res) {
  const job = await loadJob(req.params.id);
  assertOwner(job, req.user);
  const applications = await Application.find({ jobId: job._id }).sort({ appliedAt: 1, _id: 1 });
  const workers = await User.find({ _id: { $in: applications.map((item) => item.workerId) } });
  const workerById = new Map(workers.map((worker) => [String(worker._id), worker]));
  res.json(
    applications.map((application) =>
      presentApplication(application, workerById.get(String(application.workerId)), {
        includePhone: application.status === 'approved',
      })
    )
  );
}

async function mine(req, res) {
  const applications = await Application.find({ workerId: req.user._id }).sort({ appliedAt: -1 });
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
        ...presentApplication(application, null, { includePhone: false }),
        job: job
          ? presentJob(job, {
              owner: presentUser(owner, { includePhone: sharePhone }),
            })
          : null,
      };
    })
  );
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

module.exports = { apply, listForJob, mine, approve, reject, withdraw };
