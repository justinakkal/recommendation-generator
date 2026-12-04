import "./configureNodeConfig.js";

import config from "config";
import { serve } from '@hono/node-server';
import { Hono } from 'hono';

import { extractEmailRoute } from './features/emailExtract/emailExtractRoute.js';
import { logError, logInfo, requestLogMiddleware } from '@recommendation-generator/logging';

const app = new Hono();

app.use('*', requestLogMiddleware());

app.get('/health', (c) =>
  c.json({ status: 'ok', service: 'agent-gateway' }),
);

app.route('/', extractEmailRoute);

app.onError((err, c) => {
  logError('http', 'unhandled error', err);
  return c.json({ error: err.message ?? 'Internal server error' }, 500);
});

const port = Number(config.get<number>("api.port"));

serve({ fetch: app.fetch, port }, (info) => {
  logInfo('startup', `listening on http://localhost:${info.port}`);
});