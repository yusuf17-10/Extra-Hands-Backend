const { z } = require('zod');
const Job = require('../models/Job');
const User = require('../models/User');
const Application = require('../models/Application');
const { HttpError, parseOrThrow } = require('../httpError');
const { presentJob, presentUser, phonesShared } = require('../lib/present');

const jobSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(80),
  description: z.string().trim().min(1, 'Description is required').max(2000),
  requirements: z.string().trim().max(2000).optional().default(''),
  payAmount: z.coerce.number().positive('Pay amount must be greater than 0').finite(),
  startTime: z.string().refine((value) => !Number.isNaN(Date.parse(value)), 'Start time is invalid'),
  durationHours: z.coerce
    .number()
    .int('Duration must be a whole number of hours')
    .min(1, 'Duration must be between 1 and 12 hours')
    .max(12, 'Duration must be between 1 and 12 hours'),
  address: z.string().trim().min(1, 'Address is required').max(200),
  location: z.object({
    lat: z.coerce.number().min(-90).max(90),
    lng: z.coerce.number().min(-180).max(180),
  }),
});

const nearbySchema = z.object({
  lat: z.coerce.number().min(-90, 'Latitude is invalid').max(90, 'Latitude is invalid'),
  lng: z.coerce.number().min(-180, 'Longitude is invalid').max(180, 'Longitude is invalid'),
  radiusKm: z.preprocess(
    (value) => (value === undefined || value === '' ? 5 : value),
    z.coerce.number().positive('Radius must be greater than 0').max(100)
  ),
});

async function loadJob(id) {
  if (!z.string().regex(/^[a-f\d]{24}$/i).safeParse(id).success) {
    throw new HttpError(404, 'Job not found');
  }
  const job = await Job.findById(id);
  if (!job) throw new HttpError(404, 'Job not found');
  return job;
}

function assertOwner(job, user) {
  if (String(job.ownerId) !== String(user._id)) {
    throw new HttpError(403, 'Forbidden');
  }
}

function presentLocation(job) {
  const coordinates = job.location?.coordinates;
  if (!Array.isArray(coordinates) || coordinates.length < 2) return undefined;
  const [lng, lat] = coordinates;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
  return { lat, lng };
}

async function presentDetailed(job, viewer, { includeLocation = false } = {}) {
  const owner = await User.findById(job.ownerId);
  const assigned = job.assignedWorkerId ? await User.findById(job.assignedWorkerId) : null;
  const share = phonesShared(job, viewer);
  const isOwner = viewer && String(job.ownerId) === String(viewer._id);
  const isAssigned = viewer && job.assignedWorkerId && String(job.assignedWorkerId) === String(viewer._id);
  return presentJob(job, {
    ...(includeLocation ? { location: presentLocation(job) } : {}),
    owner: presentUser(owner, { includePhone: Boolean(isOwner || share) }),
    assignedWorker:
      assigned && (isOwner || isAssigned)
        ? presentUser(assigned, { includePhone: share })
        : undefined,
  });
}

async function create(req, res) {
  const data = parseOrThrow(jobSchema, req.body);
  const startTime = new Date(data.startTime);
  if (startTime <= new Date()) {
    throw new HttpError(400, 'Start time must be in the future');
  }
  const job = await Job.create({
    ownerId: req.user._id,
    title: data.title,
    description: data.description,
    requirements: data.requirements,
    payAmount: data.payAmount,
    startTime,
    durationHours: data.durationHours,
    address: data.address,
    location: { type: 'Point', coordinates: [data.location.lng, data.location.lat] },
  });
  res.status(201).json(await presentDetailed(job, req.user));
}

async function mine(req, res) {
  const jobs = await Job.find({ ownerId: req.user._id }).sort({ createdAt: -1 });
  const counts = await Application.aggregate([
    { $match: { jobId: { $in: jobs.map((job) => job._id) }, status: 'pending' } },
    { $group: { _id: '$jobId', count: { $sum: 1 } } },
  ]);
  const countByJob = new Map(counts.map((row) => [String(row._id), row.count]));
  res.json(
    jobs.map((job) => presentJob(job, { pendingCount: countByJob.get(String(job._id)) || 0 }))
  );
}

async function nearby(req, res) {
  const query = parseOrThrow(nearbySchema, req.query);
  const jobs = await Job.aggregate([
    {
      $geoNear: {
        near: { type: 'Point', coordinates: [query.lng, query.lat] },
        distanceField: 'distanceMeters',
        maxDistance: query.radiusKm * 1000,
        spherical: true,
        query: { status: 'open', startTime: { $gt: new Date() } },
      },
    },
  ]);
  const owners = await User.find({ _id: { $in: jobs.map((job) => job.ownerId) } });
  const ownerById = new Map(owners.map((owner) => [String(owner._id), owner]));
  res.json(
    jobs.map((job) => {
      const owner = ownerById.get(String(job.ownerId));
      return presentJob(job, {
        distanceKm: Math.round((job.distanceMeters / 1000) * 10) / 10,
        location: presentLocation(job),
        ownerName: owner?.name || '',
        hirerType: owner?.hirerType || (owner?.shopName ? 'business' : 'individual'),
        shopName: owner?.shopName || '',
        shopType: owner?.shopType || '',
      });
    })
  );
}

async function getOne(req, res) {
  const job = await loadJob(req.params.id);
  res.json(await presentDetailed(job, req.user, { includeLocation: true }));
}

async function cancel(req, res) {
  const job = await loadJob(req.params.id);
  assertOwner(job, req.user);
  if (!['open', 'filled'].includes(job.status)) {
    throw new HttpError(409, 'Only an open or filled job can be cancelled');
  }
  const updated = await Job.findOneAndUpdate(
    { _id: job._id, ownerId: req.user._id, status: { $in: ['open', 'filled'] } },
    { $set: { status: 'cancelled' } },
    { new: true }
  );
  if (!updated) throw new HttpError(409, 'This job could not be cancelled');
  res.json(await presentDetailed(updated, req.user));
}

async function complete(req, res) {
  const job = await loadJob(req.params.id);
  assertOwner(job, req.user);
  if (job.status !== 'filled') {
    throw new HttpError(409, 'Only a filled job can be completed');
  }
  if (job.startTime > new Date()) {
    throw new HttpError(409, 'A job can be completed only after its start time');
  }
  const updated = await Job.findOneAndUpdate(
    { _id: job._id, ownerId: req.user._id, status: 'filled', startTime: { $lte: new Date() } },
    { $set: { status: 'completed' } },
    { new: true }
  );
  if (!updated) throw new HttpError(409, 'This job could not be completed');
  res.json(await presentDetailed(updated, req.user));
}

module.exports = { create, mine, nearby, getOne, cancel, complete, loadJob, assertOwner };
