import { sendMedia } from '../services/cloudMedia.js';
import Complaint from '../models/Complaint.js';
import { randomUUID as uuidv4 } from 'node:crypto';
import { createHash } from 'node:crypto';
import { processReport, recoverReports } from '../services/triage.js';
import { decodePhoto, directory, storePhotos } from '../services/evidence.js';
import { openComplaintImage } from '../services/s3Service.js';

const COMPLAINT_STATUSES = {
  PENDING: 'pending',
  ACCEPTED: 'accepted',
  REJECTED: 'rejected',
  FIXED: 'fixed',
};

const withPopulatedRelations = (query) => {
  return query
    .populate('userId', 'name email phone')
    .populate('assignedTo', 'name email')
    .populate('statusHistory.changedBy', 'name email');
};

// Compare the previous status in the same write that records the decision and history.
const saveDecision = async (req, res, status, note, assignedTo) => {
  const allowed = {
    accepted: ['pending', 'assigned'],
    rejected: ['pending', 'assigned'],
    fixed: ['accepted'],
  };
  if (!Object.hasOwn(allowed, status)) return res.status(400).json({ message: 'Invalid complaint status transition.' });
  const now = new Date();
  const set = { status };
  if (assignedTo) set.assignedTo = assignedTo;
  if (status === 'fixed') set.resolvedAt = now;
  else set.decisionReason = note;
  const changedBy = req.user.userId;
  const update = {
    $set: set,
    $push: {
      statusHistory: { status, changedBy, changedAt: now, note },
      adminNotes: { note, addedBy: changedBy, addedAt: now },
    },
  };
  try {
    const complaint = await withPopulatedRelations(Complaint.findOneAndUpdate(
      { _id: req.params.id, status: { $in: allowed[status] } }, update, { new: true, runValidators: true }
    ));
    if (complaint) return res.json({ message: 'Complaint updated', complaint });
    if (!await Complaint.exists({ _id: req.params.id })) return res.sendStatus(404);
    return res.status(409).json({ message: 'This complaint has already changed. Refresh its details.' });
  } catch (error) {
    const statusCode = ['CastError', 'ValidationError'].includes(error.name) ? 400 : 500;
    return res.status(statusCode).json({ message: 'Could not update complaint.' });
  }
};

export const createComplaint = async (req, res) => {
  try {
    const { binId, vehicleId, category, subject, description, severity, location, attachments } = req.body;
    const requestUserId = req.user?.userId || req.user?.id || req.user?.user_id;


    const { submissionId, accountId } = req.body;
    if (accountId != null && accountId !== String(requestUserId)) return res.status(403).json({ message: 'Switch to the original account to sync.' });
    if (submissionId !== undefined && (typeof submissionId !== 'string' || !/^[a-zA-Z0-9_-]{8,100}$/.test(submissionId))) {
      return res.status(400).json({ message: 'Invalid submission ID' });
    }
    if (!category || !subject || !description) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    if (attachments != null && (!Array.isArray(attachments) || attachments.length > 2)) {
      return res.status(400).json({ message: 'Attach at most two photos.' });
    }
    for (const attachment of attachments || []) {
      if (typeof attachment?.url !== 'string' || !decodePhoto(attachment.url)) {
        return res.status(400).json({ message: 'Select an image file to attach.' });
      }
      const match = /^data:image\/[\w.+-]+;base64,/i.exec(attachment.url);
      if (!match) return res.status(400).json({ message: 'Invalid image data.' });
      if (Buffer.byteLength(attachment.url.slice(match[0].length), 'base64') > 500000) {
        return res.status(413).json({ message: 'Each image must be 500 KB or smaller.' });
      }
    }

    if (!requestUserId) {
      return res.status(401).json({ message: 'Invalid user context in token' });
    }

    const complaintData = {
      complaintId: uuidv4(),
      userId: requestUserId,
      category,
      subject,
      description,
      severity: severity || 'medium',
      submissionId, evidencePending: Boolean(attachments?.length),
      status: COMPLAINT_STATUSES.PENDING,
    };

    // Only add binId and vehicleId if they exist
    if (binId) complaintData.binId = binId;
    if (vehicleId) complaintData.vehicleId = vehicleId;

    if (location != null) {
      const { longitude, latitude } = location;
      if (!Number.isFinite(longitude) || !Number.isFinite(latitude) ||
          Math.abs(longitude) > 180 || Math.abs(latitude) > 90) {
        return res.status(400).json({ message: 'Enter valid latitude and longitude or leave both blank.' });
      }
      complaintData.location = {
        type: 'Point',
        coordinates: [location.longitude, location.latitude],
      };
    }

    const hash = createHash('sha256').update(JSON.stringify([
      category, subject, description, complaintData.severity, binId, vehicleId, location?.latitude, location?.longitude,
      (attachments || []).map(a => [a.name, a.url]),
    ])).digest('hex');
    if (submissionId) await Complaint.init();
    const lookup = () => Complaint.findOne({ userId: requestUserId, submissionId }).select('+submissionHash');
    let complaint = submissionId && await lookup();
    let created = false;
    if (!complaint) {
      try {
        complaint = await Complaint.create({ ...complaintData, submissionHash: hash,
          triage: { event: complaintData.complaintId, state: 'pending' } });
        created = true;
      } catch (err) {
        if (!submissionId || err.code !== 11000) throw err;
        complaint = await lookup();
        if (!complaint) throw err;
      }
    }
    if (complaint.submissionHash !== hash) return res.status(409).json({ message: 'Submission ID already used for different content.' });
    if (created) processReport(complaint).catch(() => console.warn('Report queued for scoring'));
    if (complaint.evidencePending) {
      try {
        const photos = await storePhotos(complaint.complaintId, attachments);
        await Complaint.updateOne({ _id: complaint._id, evidencePending: true },
          { $set: { attachments: photos, evidencePending: false } });
      } catch { console.warn('Evidence pending for', complaint.complaintId); }
    }
    const saved = await withPopulatedRelations(Complaint.findById(complaint._id));
    res.status(created ? 201 : 200).json({ message: 'Complaint submitted', complaint: saved });
  } catch (error) {
    console.error('Complaint creation error:', error);
    if (error.name === 'ValidationError' || error.name === 'CastError') {
      return res.status(400).json({ message: error.message });
    }
    res.status(500).json({ message: 'Failed to create complaint' });
  }
};

export const getComplaints = async (req, res) => {
  try {
    recoverReports();
    const { status, category, userId, severity } = req.query;
    let query = {};

    // Regular users can only see their own complaints
    if (req.user.role !== 'admin') {
      query.userId = req.user.userId;
    }

    if (status) query.status = status;
    if (category) query.category = category;
    if (severity) query.severity = severity;
    if (userId && req.user && req.user.role === 'admin') query.userId = userId;

    const complaints = await Complaint.find(query)
      .populate('userId', 'name email phone')
      .populate('assignedTo', 'name email')
      .populate('statusHistory.changedBy', 'name email')
      .sort({ createdAt: -1 })
      .lean();
    

    res.status(200).json(complaints);
  } catch (error) {
    console.error('Error in getComplaints:', error);
    res.status(500).json({ message: 'Failed to fetch complaints', error: error.message });
  }
};

export const getComplaintById = async (req, res) => {
  try {
    const filter = { _id: req.params.id };
    if (req.user.role !== 'admin') filter.userId = req.user.userId;
    const complaint = await withPopulatedRelations(Complaint.findOne(filter));

    if (!complaint) {
      return res.status(404).json({ message: 'Complaint not found' });
    }


    res.status(200).json(complaint);
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch complaint', error: error.message });
  }
};

export const getComplaintImage = async (req, res, next) => {
  try {
    const filter = { _id: req.params.id };
    if (req.user.role !== 'admin') filter.userId = req.user.userId;
    const complaint = await Complaint.findOne(filter).select('attachments').lean();
    const attachment = complaint?.attachments[Number(req.params.index)];
    if (!attachment) return res.sendStatus(404);
    if (attachment.url.startsWith('mongo:')) return await sendMedia(req, res, attachment.url.slice(6));
    if (/^private:[a-f0-9-]+\.(jpeg|png|webp)$/.test(attachment.url)) {
      res.set('Cache-Control', 'private, no-store');
      return res.sendFile(attachment.url.slice(8), { root: directory });
    }
    const object = await openComplaintImage(attachment.url);
    if (!object) return res.sendStatus(404);
    res.set('Cache-Control', 'private, max-age=300');
    res.set('Content-Type', object.ContentType || 'application/octet-stream');
    res.set('Content-Disposition', 'attachment');
    object.Body.on('error', next).pipe(res);
  } catch (err) {
    if (err.name === 'NoSuchKey') return res.sendStatus(404);
    return res.status(502).json({ message: 'Could not retrieve the complaint photo.' });
  }
};

export const updateComplaintStatus = (req, res) =>
  saveDecision(req, res, req.body.status, req.body.adminNotes || 'Status updated by admin', req.body.assignedTo);

export const acceptComplaint = (req, res) =>
  saveDecision(req, res, 'accepted', req.body.note || 'Complaint accepted by admin');

export const rejectComplaint = (req, res) =>
  saveDecision(req, res, 'rejected', req.body.note || 'Complaint rejected by admin');

export const markComplaintFixed = (req, res) =>
  saveDecision(req, res, 'fixed', req.body.note || 'Issue marked as fixed by admin');

export const assignComplaint = async (req, res) => {
  try {
    const { assignedTo } = req.body;

    if (!assignedTo) {
      return res.status(400).json({ message: 'Assigned staff ID required' });
    }

    const complaint = await Complaint.findByIdAndUpdate(
      req.params.id,
      { assignedTo, updatedAt: new Date() },
      { new: true }
    ).populate('assignedTo', 'name email');

    if (!complaint) {
      return res.status(404).json({ message: 'Complaint not found' });
    }

    res.status(200).json({ message: 'Complaint assigned', complaint });
  } catch (error) {
    res.status(500).json({ message: 'Failed to assign complaint', error: error.message });
  }
};

export const getComplaintAnalytics = async (req, res) => {
  try {
    const totalComplaints = await Complaint.countDocuments();
    const pendingComplaints = await Complaint.countDocuments({ status: COMPLAINT_STATUSES.PENDING });
    const acceptedComplaints = await Complaint.countDocuments({ status: COMPLAINT_STATUSES.ACCEPTED });
    const rejectedComplaints = await Complaint.countDocuments({ status: COMPLAINT_STATUSES.REJECTED });
    const fixedComplaints = await Complaint.countDocuments({ status: COMPLAINT_STATUSES.FIXED });
    const byCategory = await Complaint.aggregate([
      { $group: { _id: '$category', count: { $sum: 1 } } },
    ]);
    const bySeverity = await Complaint.aggregate([
      { $group: { _id: '$severity', count: { $sum: 1 } } },
    ]);

    res.status(200).json({
      totalComplaints,
      pendingComplaints,
      acceptedComplaints,
      rejectedComplaints,
      fixedComplaints,
      resolutionRate: totalComplaints > 0 ? ((fixedComplaints / totalComplaints) * 100).toFixed(2) + '%' : '0%',
      byCategory,
      bySeverity,
    });
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch analytics', error: error.message });
  }
};
