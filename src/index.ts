import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';

import apiRoutes from './routes/api.js';
import pageRoutes from './routes/pages.js';
import { ensureFolders } from './services/storage.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' })); // Large limit for raw HTML
app.use(express.static(path.join(__dirname, '../public')));

// Routes
app.use('/api', apiRoutes);
app.use('/', pageRoutes);

// Start server
async function start(): Promise<void> {
  await ensureFolders();
  app.listen(PORT, () => {
    console.log(`readlatr running at http://localhost:${PORT}`);
  });
}

start();
