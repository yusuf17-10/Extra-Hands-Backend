const express = require('express');
const { asyncHandler } = require('../httpError');
const { requireAuth, requireRole } = require('../middleware/auth');
const applications = require('../controllers/applicationController');

const router = express.Router();

router.use(requireAuth);
router.get('/mine', requireRole('worker'), asyncHandler(applications.mine));
router.get('/:id/documents/:documentId', asyncHandler(applications.downloadDocument));
router.patch('/:id/approve', requireRole('owner'), asyncHandler(applications.approve));
router.patch('/:id/reject', requireRole('owner'), asyncHandler(applications.reject));
router.patch('/:id/withdraw', requireRole('worker'), asyncHandler(applications.withdraw));

module.exports = router;
