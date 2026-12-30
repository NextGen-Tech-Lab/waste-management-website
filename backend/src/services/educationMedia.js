import { databaseMedia, saveMedia, removeMedia, sendMedia } from './cloudMedia.js';
import { createReadStream } from 'node:fs';
import { usage } from './evidence.js';
import multer from 'multer';
import { mkdirSync } from 'node:fs';
import { open, unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import EducationContent from '../models/EducationContent.js';

const directory = fileURLToPath(new URL('../../uploads/education/', import.meta.url));
const extensions = { 'video/mp4': '.mp4', 'video/webm': '.webm' };
const receive = multer({
  storage: multer.diskStorage({
    destination(req, file, done) {
      try { mkdirSync(directory, { recursive: true }); done(null, directory); }
      catch (error) { done(error); }
    },
    filename(req, file, done) { done(null, randomUUID() + extensions[file.mimetype]); },
  }),
  limits: { files: 1, fileSize: 20000000, fields: 4 },
  fileFilter(req, file, done) {
    if (!extensions[file.mimetype]) return done(new Error('Choose an MP4 or WebM video.'));
    done(null, true);
  },
}).single('video');

export async function removeVideoFile(name) {
  if (name?.startsWith('mongo:')) return removeMedia(name.slice(6));
  if (name) await unlink(path.join(directory, path.basename(name))).catch(error => {
    if (error.code !== 'ENOENT') console.error('Education video cleanup failed', error.message);
  });
}

export function uploadVideo(req, res) {
  receive(req, res, async error => {
    if (error) return res.status(error.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({
      message: error.code === 'LIMIT_FILE_SIZE' ? 'Maximum video size is 20 MB.' : error.message,
    });
    if (!req.file) return res.status(400).json({ message: 'Select a video file.' });
    let stored = req.file.filename;
    try {
      if (await usage(directory) > 400000000) throw Error('Video budget reached. Use a YouTube link.');
      const handle = await open(req.file.path);
      const header = Buffer.alloc(12);
      try { await handle.read(header, 0, header.length, 0); } finally { await handle.close(); }
      const valid = req.file.mimetype === 'video/mp4' ? header.toString('ascii', 4, 8) === 'ftyp'
        : header.readUInt32BE(0) === 0x1a45dfa3;
      if (!valid) throw new Error('The file does not match its video format.');
      if (databaseMedia()) {
        await saveMedia(stored, req.file.mimetype, req.file.size, () => createReadStream(req.file.path));
        stored = 'mongo:' + stored;
        await removeVideoFile(req.file.filename);
      }
      const content = await EducationContent.create({
        contentId: randomUUID(), title: req.body.title, description: req.body.description,
        category: req.body.category, contentType: 'video', localFile: stored,
        uploadedBy: req.user.userId, published: false,
      });
      return res.status(201).json({ message: 'Video saved as a draft', content });
    } catch (err) {
      await removeVideoFile(stored);
      return res.status(400).json({ message: err.message });
    }
  });
}

export async function streamVideo(req, res, next) {
  try {
    const filter = { _id: req.params.id };
    if (req.user.role !== 'admin') filter.published = true;
    const content = await EducationContent.findOne(filter).select('localFile');
    if (!content?.localFile) return res.sendStatus(404);
    if (content.localFile.startsWith('mongo:')) return await sendMedia(req, res, content.localFile.slice(6));
    return res.sendFile(content.localFile, { root: directory, cacheControl: false }, err => {
      if (err) next(err);
    });
  } catch (err) { next(err); }
}
