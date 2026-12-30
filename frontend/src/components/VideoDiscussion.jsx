import { useEffect, useState } from 'react';
import { Alert, Box, Button, TextField, Typography } from '@mui/material';
import educationService from '../services/educationService.js';

export default function VideoDiscussion({ video, onReaction }) {
  const [comments, setComments] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    educationService.comments(video._id).then(items => {
      if (active) setComments(previous => [...new Map([...items, ...previous].map(item => [item._id, item])).values()]);
    }).catch(() => { if (active) setError('Could not load comments.'); });
    return () => { active = false; };
  }, [video._id]);

  async function react(kind) {
    setBusy(true);
    setError('');
    try {
      const result = await educationService.likeContent(video._id, video.myReaction === kind ? null : kind);
      onReaction(video._id, result);
    } catch { setError('Could not save your reaction. Please try again.'); }
    finally { setBusy(false); }
  }

  async function submit(event) {
    event.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    setError('');
    try {
      const comment = await educationService.comment(video._id, text.trim());
      setComments(previous => [...previous, comment]);
      setText('');
    } catch { setError('Your comment could not be posted. Please try again.'); }
    finally { setBusy(false); }
  }

  return <Box sx={{ mt: 2 }}>
    {error && <Alert severity="error">{error}</Alert>}
    {['like','dislike'].map(kind => <Button key={kind} sx={{ mr: 1 }}
      disabled={busy || !video.detailLoaded} aria-pressed={video.myReaction === kind}
      variant={video.myReaction === kind ? 'contained' : 'outlined'} onClick={() => react(kind)}>
      {kind === 'like' ? 'Like' : 'Dislike'} · {video[kind + 's'] || 0}
    </Button>)}
    <Typography variant="h6" sx={{ mt: 2 }}>Comments</Typography>
    {comments.map(item => <Box key={item._id} sx={{ my: 1, overflowWrap: 'anywhere' }}>
      <strong>{item.author?.name || 'Resident'}</strong><Typography>{item.text}</Typography>
    </Box>)}
    <Box component="form" onSubmit={submit} sx={{ display:'flex', alignItems:'center', gap:1, my:2 }}>
      <TextField fullWidth label="Add a comment" size="small" value={text} inputProps={{ maxLength:1000 }}
        onChange={event => setText(event.target.value)} />
      <Button type="submit" disabled={busy || !text.trim()}>Post</Button>
    </Box>
  </Box>;
}
