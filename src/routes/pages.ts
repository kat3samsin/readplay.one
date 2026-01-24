import { Router, Request, Response } from 'express';
import type { Router as RouterType } from 'express';
import { generateBookmarkletScript } from '../utils/bookmarklet.js';

const router: RouterType = Router();

// Serve bookmarklet script
router.get('/bookmarklet.js', (req: Request, res: Response) => {
  const serverUrl = `${req.protocol}://${req.get('host')}`;
  const script = generateBookmarkletScript(serverUrl);
  res.set('Content-Type', 'application/javascript');
  res.send(script);
});

export default router;
