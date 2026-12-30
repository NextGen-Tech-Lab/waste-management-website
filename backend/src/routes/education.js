import { uploadVideo, streamVideo } from '../services/educationMedia.js';
import express from 'express';
import {
  addComment, listComments,
  createContent,
  getContent,
  getContentById,
  updateContent,
  deleteContent,
  likeContent,
  getContentAnalytics,
} from '../controllers/educationController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { apiLimiter, createLimiter } from '../middleware/rateLimiter.js';

const router = express.Router();

router.get('/', apiLimiter, authenticate, getContent);
router.get('/analytics', authenticate, authorize('admin'), getContentAnalytics);
router.post('/uploads', authenticate, authorize('admin'), uploadVideo);
router.get('/:id/media', authenticate, streamVideo);
router.get('/:id/comments', authenticate, listComments);
router.post('/:id/comments', authenticate, createLimiter, addComment);
router.get('/:id', apiLimiter, authenticate, getContentById);
router.post('/', authenticate, authorize('admin'), createLimiter, createContent);
router.put('/:id', authenticate, authorize('admin'), updateContent);
router.delete('/:id', authenticate, authorize('admin'), deleteContent);
router.put('/:id/like', authenticate, likeContent);

export default router;
