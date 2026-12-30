import mongoose from 'mongoose';
import { pipeline } from 'node:stream/promises';

const bucket = () => new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'ecoMedia' });
const files = () => mongoose.connection.db.collection('ecoMedia.files');
export const databaseMedia = () => process.env.MEDIA_STORAGE === 'mongodb';

// Single free web process. Serialize uploads to keep the total below the
// application budget, leaving room for other records in the shared database.
let pending = Promise.resolve();
export function saveMedia(name, mime, size, source) {
  const operation = pending.then(async () => {
    if (await files().findOne({ filename: name }, { projection: { _id: 1 } })) return;
    const [used] = await files().aggregate([{ $group: { _id: null, bytes: { $sum: '$length' } } }]).toArray();
    const budget = Number(process.env.MEDIA_BUDGET_BYTES || 100000000);
    if (!(budget > 0) || (used?.bytes || 0) + size > budget) {
      throw Error('Media budget reached. Use a YouTube link or retry photos later.');
    }
    const upload = bucket().openUploadStream(name, { metadata: { mime } });
    try { await pipeline(source(), upload); }
    catch (error) {
      await upload.abort().catch(() => {});
      throw error;
    }
  });
  pending = operation.catch(() => {});
  return operation;
}

export async function removeMedia(name) {
  const file = await files().findOne({ filename: name });
  if (file) await bucket().delete(file._id);
}

export async function sendMedia(req, res, name) {
  const file = await files().findOne({ filename: name });
  if (!file) return res.sendStatus(404);
  let start = 0, end = file.length - 1;
  res.set({ 'Cache-Control': 'private, no-store', 'Accept-Ranges': 'bytes', 'Content-Type': file.metadata.mime });
  if (req.headers.range) {
    const ranges = req.range(file.length);
    if (!Array.isArray(ranges) || ranges.length !== 1 || ranges.type !== 'bytes') {
      return res.status(416).set('Content-Range', 'bytes */' + file.length).end();
    }
    ({ start, end } = ranges[0]);
    res.status(206).set('Content-Range', 'bytes ' + start + '-' + end + '/' + file.length);
  }
  res.set('Content-Length', String(end - start + 1));
  if (req.method === 'HEAD') return res.end();
  await pipeline(bucket().openDownloadStream(file._id, { start, end: end + 1 }), res);
}
