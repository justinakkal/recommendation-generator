import "./configureNodeConfig.js";

import config from "config";
import { serve } from '@hono/node-server';
import { Hono } from 'hono';

import { extractEmailRoute } from './features/emailExtract/emailExtractRoute.js';

const app = new Hono();

app.get('/health', (c) =>
  c.json({ status: 'ok', service: 'agent-gateway' }),
);

app.route('/', extractEmailRoute);

const port = Number(config.get<number>("api.port"));

serve({ fetch: app.fetch, port }, (info) => {
  process.stdout.write(
    `agent-gateway listening on http://localhost:${info.port}\n`,
  );
});