import { useEffect, useState } from 'react';
import { Box } from '@mui/material';
import apiClient from '../services/apiClient.js';

export default function ComplaintPhoto({ attachment, complaintId, index, small }) {
  const [photoUrl, setPhotoUrl] = useState('');
  const privatePhoto = /^(private|mongo):/.test(attachment.url) || /^https:\/\/[^/]+\.s3\.[^/]+\.amazonaws\.com\/complaints\//.test(attachment.url);
  useEffect(() => {
    if (!privatePhoto) return;
    const controller = new AbortController();
    let url;
    setPhotoUrl('');
    apiClient.get(`/complaints/${complaintId}/photos/${index}`, {
      responseType: 'blob', signal: controller.signal,
    }).then(({ data }) => {
      if (!controller.signal.aborted) {
        url = URL.createObjectURL(data);
        setPhotoUrl(url);
      }
    }).catch(() => {
      if (!controller.signal.aborted) setPhotoUrl(attachment.url);
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [privatePhoto, attachment.url, complaintId, index]);
  return <Box component="img" src={(privatePhoto ? photoUrl : attachment.url) || undefined}
    alt={attachment.name || `Attachment ${index + 1}`}
    sx={{ width: small ? 52 : 90, height: small ? 52 : 90, borderRadius: 1, border: '1px solid #d7e8de', objectFit: 'cover' }} />;
}
