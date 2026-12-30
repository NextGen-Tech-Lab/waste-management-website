import 'dotenv/config';
import { fileURLToPath } from 'node:url';
import { initializeOnWake } from './src/controllers/routeController.js';
import { authenticate, authorize } from './src/middleware/auth.js';
import { bootstrap } from './src/services/bootstrap.js';
import mongoose from 'mongoose';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import http from 'http';
import os from 'os';
import connectDB from './config/database.js';
import { errorHandler, notFound } from './src/middleware/errorHandler.js';
import { initializeSocket } from './src/socket/socketHandler.js';

// Routes
import authRoutes from './src/routes/auth.js';
import binRoutes from './src/routes/bins.js';
import vehicleRoutes from './src/routes/vehicles.js';
import complaintRoutes from './src/routes/complaints.js';
import educationRoutes from './src/routes/education.js';
import routeRoutes from './src/routes/routes.js';
import awsRoutes from './src/routes/aws.js';

const production = process.env.NODE_ENV === 'production';

// Initialize express app
const app = express();

// Connect to MongoDB
await connectDB();
await bootstrap();
await initializeOnWake();
if (process.env.TRUST_PROXY_HOPS === '1') app.set('trust proxy', 1);

// Middleware
app.use(helmet({
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  contentSecurityPolicy: { directives: {
    imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
    mediaSrc: ["'self'", 'blob:'],
    frameSrc: ["'self'", 'https://www.youtube-nocookie.com', 'https://www.youtube.com'],
    connectSrc: ["'self'", 'https://nominatim.openstreetmap.org', 'https://router.project-osrm.org'],
    upgradeInsecureRequests: production ? [] : null,
  } },
}));

const localOrigins = Object.values(os.networkInterfaces())
  .flat()
  .filter((entry) => entry && entry.family === 'IPv4' && !entry.internal && entry.address)
  .map((entry) => `http://${entry.address}:3000`);

const allowedOrigins = [
  ...(process.env.CORS_ORIGIN || (production ? '' : 'http://localhost:3000,http://localhost:3001'))
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean),
  ...(production ? [] : localOrigins),
];

app.use(cors({
  origin: allowedOrigins,
  credentials: true,
}));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ limit: '2mb', extended: true }));

// Request logging middleware
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
  next();
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  const ready = mongoose.connection.readyState === 1;
  res.status(ready ? 200 : 503).json({ ready, release: process.env.RELEASE_ID || process.env.RENDER_GIT_COMMIT?.slice(0,8) || 'local', timestamp: new Date() });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/bins', binRoutes);
app.use('/api/vehicles', vehicleRoutes);
app.use('/api/complaints', complaintRoutes);
app.use('/api/education', educationRoutes);
app.use('/api/routes', routeRoutes);
if (process.env.ENABLE_AWS_ROUTES === '1') app.use('/api/aws', authenticate, authorize('admin'), awsRoutes);

if (process.env.SERVE_FRONTEND === '1') {
  const root = fileURLToPath(new URL('../frontend/dist/', import.meta.url));
  app.use(express.static(root));
  app.get(/^(?!\/api(?:\/|$)).*/, (req, res) => res.sendFile('index.html', { root }));
}

// 404 handler
app.use(notFound);

// Error handler
app.use(errorHandler);

// Create HTTP server with Socket.IO
const httpServer = http.createServer(app);
if (!production) initializeSocket(httpServer);

// Server configuration
const PORT = process.env.PORT || 5000;
const NODE_ENV = process.env.NODE_ENV || 'development';

// Start server
httpServer.listen(PORT, process.env.BIND_HOST || '0.0.0.0', () => {
  console.log(`
    ╔═══════════════════════════════════════════════════════════════╗
    ║  Waste Management Backend Server Started                      ║
    ║  Environment: ${NODE_ENV === 'production' ? 'PRODUCTION' : 'DEVELOPMENT'}                                       ║
    ║  Port: ${PORT}                                                    ║
    ║  MongoDB: Connected                                           ║
    ║  Fleet delivery: HTTP polling                                 ║
    ╚═══════════════════════════════════════════════════════════════╝
  `);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully');
  httpServer.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});

export default app;
