import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { readFileSync } from 'node:fs';
import EducationContent from './src/models/EducationContent.js';
import User from './src/models/User.js';

dotenv.config();
const catalog = JSON.parse(readFileSync(new URL('./src/data/educationVideos.json', import.meta.url)));
try {
  await mongoose.connect(process.env.MONGODB_URI);
  const admin = await User.findOne({ role: 'admin' });
  if (!admin) throw new Error('Create an administrator before seeding education videos.');
  for (const video of catalog) {
    const contentId = 'education-' + new URL(video.videoURL).searchParams.get('v');
    await EducationContent.updateOne({ $or: [{ contentId }, { videoURL: video.videoURL }] }, {
      $setOnInsert: {
        contentId, title: video.title, description: 'Video by ' + video.creator,
        videoURL: video.videoURL, category: video.category, thumbnail: video.thumbnail,
        contentType: 'video', uploadedBy: admin._id, published: true,
      },
    }, { upsert: true, runValidators: true });
  }
  console.log('Education catalog seeded:', catalog.length, 'videos');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
