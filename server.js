import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const port = Number(process.env.PORT) || 3000;
const host = '0.0.0.0';

// Health check endpoints for Cloud Run startup/liveness probes
app.get('/_healthz', (_req, res) => {
  res.status(200).send('OK');
});

app.get('/healthz', (_req, res) => {
  res.status(200).send('OK');
});

const distPath = path.resolve(__dirname, 'dist');

// Serve static assets from Vite build output
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));

  // SPA fallback for client-side routing
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
} else {
  console.warn('Warning: dist/ folder not found. Running in fallback mode.');
  app.get('*', (_req, res) => {
    res.status(200).send('Application is initializing.');
  });
}

app.listen(port, host, () => {
  console.log(`Production server running on http://${host}:${port}`);
});
