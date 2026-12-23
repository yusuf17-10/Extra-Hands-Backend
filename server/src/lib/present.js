function presentUser(user, { includePhone = false } = {}) {
  if (!user) return null;
  const out = {
    _id: user._id,
    name: user.name,
    role: user.role,
    createdAt: user.createdAt,
  };
  if (user.role === 'owner') {
    out.hirerType = user.hirerType || (user.shopName ? 'business' : 'individual');
    if (out.hirerType === 'business') {
      out.shopName = user.shopName;
      out.shopType = user.shopType;
      out.shopAddress = user.shopAddress;
    }
  }
  if (includePhone) out.phone = user.phone;
  return out;
}

function presentJob(job, extras = {}) {
  return {
    _id: job._id,
    ownerId: job.ownerId,
    title: job.title,
    description: job.description,
    requirements: job.requirements || '',
    payAmount: job.payAmount,
    startTime: job.startTime,
    durationHours: job.durationHours,
    address: job.address,
    status: job.status,
    assignedWorkerId: job.assignedWorkerId || null,
    createdAt: job.createdAt,
    ...extras,
  };
}

function phonesShared(job, viewer) {
  if (!viewer || !job.assignedWorkerId || job.status === 'open') return false;
  const viewerId = String(viewer._id);
  return String(job.ownerId) === viewerId || String(job.assignedWorkerId) === viewerId;
}

module.exports = { presentUser, presentJob, phonesShared };
