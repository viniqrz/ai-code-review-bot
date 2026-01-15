import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import type { Env } from './types';
import { handleWebhook } from './handlers/webhook';
import {
  listRepositories,
  getReviewHistory,
  getReviewDetails,
  updateRepoConfig,
  healthCheck,
} from './handlers/api';

// Create Hono app with environment bindings
const app = new Hono<{ Bindings: Env }>();

// Middleware
app.use('*', logger());
app.use(
  '/api/*',
  cors({
    origin: '*',
    allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
  })
);

// Health check
app.get('/health', healthCheck);

// GitHub webhook endpoint
app.post('/webhook', handleWebhook);

// API endpoints
app.get('/api/repos', listRepositories);
app.get('/api/repos/:id/reviews', getReviewHistory);
app.get('/api/reviews/:id', getReviewDetails);
app.post('/api/repos/:id/config', updateRepoConfig);

// 404 handler
app.notFound((c) => {
  return c.json({ error: 'Not found', path: c.req.path }, 404);
});

// Error handler
app.onError((err, c) => {
  console.error('Unhandled error:', err);
  return c.json(
    {
      error: 'Internal server error',
      message: err.message,
    },
    500
  );
});

export default app;
