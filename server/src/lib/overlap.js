function jobEnd(job) {
  return new Date(new Date(job.startTime).getTime() + Number(job.durationHours) * 60 * 60 * 1000);
}

function overlaps(a, b) {
  return new Date(a.startTime) < jobEnd(b) && new Date(b.startTime) < jobEnd(a);
}

module.exports = { jobEnd, overlaps };
