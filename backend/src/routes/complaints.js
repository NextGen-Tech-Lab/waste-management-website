import express from 'express';
import rateLimit from 'express-rate-limit';
import {
  createComplaint,
  getComplaints,
  getComplaintById,
  getComplaintImage,
  updateComplaintStatus,
  assignComplaint,
  acceptComplaint,
  rejectComplaint,
  markComplaintFixed,
  getComplaintAnalytics,
} from '../controllers/complaintController.js';
import { authenticate, authorize } from '../middleware/auth.js';


const router = express.Router();
// Each authenticated resident has a separate quota behind the deployment proxy.
const readLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 240, keyGenerator: req => req.user.userId });
const createLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 50, keyGenerator: req => req.user.userId });

router.get('/', authenticate, readLimiter, getComplaints);
router.get('/analytics', authenticate, authorize('admin'), getComplaintAnalytics);
router.get('/:id/photos/:index', authenticate, getComplaintImage);
router.get('/:id', authenticate, readLimiter, getComplaintById);
router.post('/', authenticate, createLimiter, createComplaint);
router.put('/:id/status', authenticate, authorize('admin'), updateComplaintStatus);
router.put('/:id/assign', authenticate, authorize('admin'), assignComplaint);
router.put('/:id/accept', authenticate, authorize('admin'), acceptComplaint);
router.put('/:id/reject', authenticate, authorize('admin'), rejectComplaint);
router.put('/:id/fix', authenticate, authorize('admin'), markComplaintFixed);

export default router;
