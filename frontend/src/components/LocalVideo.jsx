import { useEffect, useState } from 'react';
import educationService from '../services/educationService.js';

export default function LocalVideo({ video }) {
  const [src, setSrc] = useState('');
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let objectURL;
    educationService.media(video._id, controller.signal).then(file => {
      if (!controller.signal.aborted) {
        objectURL = URL.createObjectURL(file);
        setSrc(objectURL);
      }
    }).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => { controller.abort(); if (objectURL) URL.revokeObjectURL(objectURL); };
  }, [video._id]);
  const style = { position:'absolute', inset:0, width:'100%', height:'100%', color:'white' };
  if (!src || error) return <div style={style} role="status">{error ? 'This video could not be played.' : 'Loading video…'}</div>;
  return <video src={src} controls playsInline title={video.title} style={style} onError={() => setError(true)} />;
}
