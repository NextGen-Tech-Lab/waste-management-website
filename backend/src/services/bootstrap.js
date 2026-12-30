import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import User from '../models/User.js';
import EducationContent from '../models/EducationContent.js';

export async function bootstrap() {
  const { INITIAL_ADMIN_EMAIL, INITIAL_ADMIN_PASSWORD } = process.env;
  if (!INITIAL_ADMIN_EMAIL && !INITIAL_ADMIN_PASSWORD) return;
  const email = INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
  if (!email || !INITIAL_ADMIN_PASSWORD || INITIAL_ADMIN_PASSWORD.length < 14) {
    throw Error('Provide an initial admin email and a unique password of at least 14 characters.');
  }
  let admin = await User.findOne({ email });
  if (admin && admin.role !== 'admin') throw Error('The initial administrator email is already registered as a citizen.');
  if (!admin) {
    if (await User.exists({ role: 'admin' })) throw Error('An administrator already exists. Remove bootstrap settings.');
    admin = await User.create({
      userId: randomUUID(), email, role: 'admin', password: INITIAL_ADMIN_PASSWORD,
      name: 'EcoManage Administrator', phone: 'Not provided',
    });
  }
  if (await EducationContent.exists({})) return;
  const catalog = JSON.parse(readFileSync(new URL('../data/educationVideos.json', import.meta.url)));
  await EducationContent.insertMany(catalog.map(video => ({
    contentId: 'education-' + new URL(video.videoURL).searchParams.get('v'),
    title: video.title, description: 'Video by ' + video.creator,
    videoURL: video.videoURL, thumbnail: video.thumbnail, category: video.category,
    contentType: 'video', published: true, uploadedBy: admin._id,
  })));
}
