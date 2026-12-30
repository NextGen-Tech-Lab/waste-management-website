import { useEffect, useState } from 'react';
import { Alert, Box, Container, Typography, Card, CardContent, Grid, LinearProgress } from '@mui/material';
import apiClient from '../services/apiClient';

export default function Impact() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      try {
        const response = await apiClient.get('/routes/impact', { signal: controller.signal, timeout: 10000 });
        setData(response.data);
        setFailed(false);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    refresh();
    const timer = setInterval(refresh, 30000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, []);

  const total = data?.routes.reduce((sum, route) => sum + route.litres, 0);
  return <Box>
    <Box sx={{ background: 'linear-gradient(135deg, #2e7d32, #388e3c)', color: 'white', py: 6 }}>
      <Container maxWidth="lg">
        <Typography variant="h4" component="h1" fontWeight={700}>Chennai collection impact</Typography>
        <Typography>Recorded pickups from the Chennai route simulation</Typography>
      </Container>
    </Box>
    <Container maxWidth="lg" sx={{ py: 4 }}>
      {failed && <Alert severity="warning">Updates unavailable. Showing the last available records.</Alert>}
      {!data && !failed && <LinearProgress />}
      {data && <>
        <Grid container spacing={2}>
          {[
            ['Collection routes', data.routes.length],
            ['Collection points', data.points],
            ['Points serviced at least once', data.serviced],
            ['Simulated volume collected', total.toLocaleString('en-IN') + ' L'],
          ].map(([label, value]) => <Grid item xs={12} sm={6} md={3} key={label}>
            <Card sx={{ height: '100%', borderTop: '4px solid #1b5e20' }}><CardContent>
              <Typography variant="h4" color="primary" fontWeight={700}>{value}</Typography>
              <Typography>{label}</Typography>
            </CardContent></Card>
          </Grid>)}
        </Grid>
        <Typography variant="h5" component="h2" sx={{ mt: 5 }}>Share of collected volume by route</Typography>
        {data.routes.map(route => <Box key={route.name} sx={{ my: 3 }}>
          <Typography>{route.name} · {route.litres.toLocaleString('en-IN')} L</Typography>
          <LinearProgress aria-label={route.name} variant="determinate" value={total ? 100 * route.litres / total : 0} sx={{ height: 8, borderRadius: 2, mt: 1 }} />
        </Box>)}
        <Typography color="text.secondary">Volume is estimated from bin capacity and fill level at pickup. Shared points count once. Updated {new Date(data.updatedAt).toLocaleString('en-IN')}.</Typography>
      </>}
    </Container>
  </Box>;
}
