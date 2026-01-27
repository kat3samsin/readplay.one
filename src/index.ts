import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { readFileSync } from 'fs';

import apiRoutes from './routes/api.js';
import pageRoutes from './routes/pages.js';
import { ensureFolders } from './services/storage.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;

// Paths for static files and SPA shell
const publicDir = path.join(__dirname, '../public');
const indexHtmlPath = path.join(publicDir, 'index.html');

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' })); // Large limit for raw HTML

// SPA routes - serve index.html for client-side routes BEFORE static middleware
// Pre-load index.html content at startup for SPA routing
const indexHtmlContent = readFileSync(indexHtmlPath, 'utf-8');

const spaRoutes = ['/', '/queue', '/later.html', '/library', '/highlights.html', '/highlights', '/reader.html', '/reader'];
app.get(spaRoutes, (req, res, next) => {
  // Skip if requesting a file extension other than .html (let static middleware handle)
  if (req.path.match(/\.[a-z]+$/i) && !req.path.endsWith('.html')) {
    return next();
  }
  res.type('html').send(indexHtmlContent);
});

// Static files (JS, CSS, images, etc.)
app.use(express.static(publicDir));

// Routes
app.use('/api', apiRoutes);
app.use('/', pageRoutes);

// Start server
async function start(): Promise<void> {
  await ensureFolders();
  app.listen(PORT, () => {
    console.log(`ReadPlay running at http://localhost:${PORT}`);
  });
}

start();
