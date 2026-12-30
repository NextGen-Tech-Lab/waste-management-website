import { databaseMedia, saveMedia } from './cloudMedia.js';
import { Readable } from 'node:stream';
import { mkdir, readdir, stat, writeFile, rename, unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { uploadBase64ToS3 } from './s3Service.js';

export const directory = fileURLToPath(new URL('../../uploads/evidence/', import.meta.url));

export async function usage(path) {
  const names = await readdir(path).catch(e => { if (e.code === 'ENOENT') return []; throw e; });
  const sizes = await Promise.all(names.map(async name => (await stat(path + name)).size));
  return sizes.reduce((a,b) => a + b, 0);
}

export function decodePhoto(url) {
  const bytes = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
  const type = bytes.subarray(0,3).toString('hex') === 'ffd8ff' ? 'jpeg' :
    bytes.subarray(0,8).toString('hex') === '89504e470d0a1a0a' ? 'png' :
    bytes.toString('ascii',0,4) === 'RIFF' && bytes.toString('ascii',8,12) === 'WEBP' ? 'webp' : null;
  if (!type || !url.startsWith('data:image/' + type + ';base64,')) return null;
  return { bytes, type };
}

let writes = Promise.resolve();
export function storePhotos(id, photos) {
  const task = writes.then(async () => {
    const saved = [];
    for (const [i, photo] of photos.entries()) {
      const { bytes, type } = decodePhoto(photo.url);
      let url;
      if (databaseMedia()) {
        const name = id + '-' + i + '.' + type;
        await saveMedia(name, 'image/' + type, bytes.length, () => Readable.from([bytes]));
        url = 'mongo:' + name;
      } else if (process.env.LOCAL_EVIDENCE === '1') {
        await mkdir(directory, { recursive: true });
        const name = id + '-' + i + '.' + type;
        const dest = directory + name;
        if (!(await stat(dest).catch(() => null))) {
          if (await usage(directory) + bytes.length > Number(process.env.PHOTO_BUDGET_BYTES ?? 300000000)) {
            throw Error('Photo budget reached');
          }
          const temp = directory + randomUUID();
          try { await writeFile(temp, bytes); await rename(temp, dest); }
          finally { await unlink(temp).catch(() => {}); }
        }
        url = 'private:' + name;
      } else url = (await uploadBase64ToS3(photo.url, photo.name)).url;
      saved.push({ url, type: 'image', name: photo.name, size: bytes.length });
    }
    return saved;
  });
  writes = task.catch(() => {});
  return task;
}
