const express = require('express');
const { asyncHandler } = require('../httpError');
const { requireAuth, requireRole } = require('../middleware/auth');
const jobs = require('../controllers/jobController');
const applications = require('../controllers/applicationController');

const router = express.Router();

router.use(requireAuth);
router.post('/', requireRole('owner'), asyncHandler(jobs.create));
router.get('/mine', requireRole('owner'), asyncHandler(jobs.mine));
router.get('/nearby', requireRole('worker'), asyncHandler(jobs.nearby));
router.get('/:id', asyncHandler(jobs.getOne));
router.patch('/:id/cancel', requireRole('owner'), asyncHandler(jobs.cancel));
router.patch('/:id/complete', requireRole('owner'), asyncHandler(jobs.complete));
router.post('/:id/apply', requireRole('worker'), asyncHandler(applications.apply));
router.get('/:id/applications', requireRole('owner'), asyncHandler(applications.listForJob));

module.exports = router;
