import { Router, Request, Response } from 'express';
import type { Router as RouterType } from 'express';
import { extractFromUrl, extractFromHtml } from '../services/extractor.js';
import { htmlToMarkdown, markdownToHtml } from '../services/markdown.js';
import {
  saveArticle,
  listArticles,
  getArticle,
  updateArticle,
  deleteArticle,
  getFolders,
  createFolder,
  findArticleByUrl
} from '../services/storage.js';
import { generateEpub, generateDigestEpub } from '../services/epub.js';
import { sendToKindle } from '../services/kindle.js';
import { generateBookmarklet } from '../utils/bookmarklet.js';

const router: RouterType = Router();

// Save article (URL, raw HTML, or pre-extracted content)
router.post('/articles', async (req: Request, res: Response) => {
  try {
    const { url, html, title, force, content, source, author } = req.body;

    if (!url && !html && !content) {
      res.status(400).json({ error: 'URL, HTML, or content required' });
      return;
    }

    // Check for duplicate URL (unless force=true to override)
    if (url && !force) {
      const existing = await findArticleByUrl(url);
      if (existing) {
        res.status(409).json({
          error: 'Article already exists',
          existing: {
            slug: existing.slug,
            title: existing.title,
            folder: existing.folder,
            saved: existing.saved
          }
        });
        return;
      }
    }

    let article;

    // Check if content was pre-extracted (Twitter, Reddit, etc.)
    if (content && source) {
      // Content is already markdown from browser extension
      article = {
        title: title || 'Untitled',
        author: author || '',
        url: url || '',
        content: content,
        source: source
      };
    } else if (html) {
      // Bookmarklet sent raw HTML
      article = extractFromHtml(html, url);
      // Convert HTML content to markdown
      article.content = htmlToMarkdown(article.content);
    } else {
      // Just a URL, fetch it
      article = await extractFromUrl(url);
      // Convert HTML content to markdown
      article.content = htmlToMarkdown(article.content);
    }

    const result = await saveArticle(article);
    res.json({ success: true, ...result });
  } catch (err) {
    console.error('Save article error:', err);
    res.status(500).json({ error: (err as Error).message });
  }
});

// List all articles
router.get('/articles', async (req: Request, res: Response) => {
  try {
    const folder = req.query.folder;
    const folderStr = typeof folder === 'string' ? folder : null;
    const articles = await listArticles(folderStr);
    res.json(articles);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Get single article (also updates lastAccessed for decay tracking)
router.get('/articles/:slug', async (req: Request<{ slug: string }>, res: Response) => {
  try {
    const article = await getArticle(req.params.slug);
    if (!article) {
      res.status(404).json({ error: 'Article not found' });
      return;
    }

    // Update lastAccessed timestamp (fire and forget - don't wait)
    updateArticle(req.params.slug, {
      lastAccessed: new Date().toISOString().split('T')[0]
    }).catch(() => { /* ignore errors updating lastAccessed */ });

    res.json(article);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Update article
router.patch('/articles/:slug', async (req: Request<{ slug: string }>, res: Response) => {
  try {
    const result = await updateArticle(req.params.slug, req.body);
    if (!result) {
      res.status(404).json({ error: 'Article not found' });
      return;
    }
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Delete article
router.delete('/articles/:slug', async (req: Request<{ slug: string }>, res: Response) => {
  try {
    const deleted = await deleteArticle(req.params.slug);
    if (!deleted) {
      res.status(404).json({ error: 'Article not found' });
      return;
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Bulk operations on articles
router.post('/articles/bulk', async (req: Request, res: Response) => {
  try {
    const { slugs, action, folder } = req.body;

    if (!slugs || !Array.isArray(slugs) || slugs.length === 0) {
      res.status(400).json({ error: 'No articles selected' });
      return;
    }

    if (!action) {
      res.status(400).json({ error: 'Action required' });
      return;
    }

    const results = { success: 0, failed: 0 };

    for (const slug of slugs) {
      try {
        if (action === 'delete') {
          await deleteArticle(slug);
          results.success++;
        } else if (action === 'archive') {
          await updateArticle(slug, { folder: 'archived', read: true });
          results.success++;
        } else if (action === 'move' && folder) {
          await updateArticle(slug, { folder });
          results.success++;
        }
      } catch {
        results.failed++;
      }
    }

    res.json({ success: true, processed: results.success, failed: results.failed });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Download article as EPUB
router.get('/articles/:slug/epub', async (req: Request<{ slug: string }>, res: Response) => {
  try {
    const article = await getArticle(req.params.slug);
    if (!article) {
      res.status(404).json({ error: 'Article not found' });
      return;
    }

    // Convert markdown back to HTML for EPUB
    const htmlContent = markdownToHtml(article.content);
    const epubBuffer = await generateEpub({ ...article, content: htmlContent });

    res.set({
      'Content-Type': 'application/epub+zip',
      'Content-Disposition': `attachment; filename="${article.slug}.epub"`
    });
    res.send(epubBuffer);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Send article to Kindle
router.post('/articles/:slug/kindle', async (req: Request<{ slug: string }>, res: Response) => {
  try {
    const article = await getArticle(req.params.slug);
    if (!article) {
      res.status(404).json({ error: 'Article not found' });
      return;
    }

    const htmlContent = markdownToHtml(article.content);
    const epubBuffer = await generateEpub({ ...article, content: htmlContent });
    await sendToKindle(epubBuffer, `${article.slug}.epub`);

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Download digest EPUB (all unread articles)
router.get('/digest/epub', async (req: Request, res: Response) => {
  try {
    const articles = await listArticles();
    const unread = articles.filter(a => !a.read);

    if (unread.length === 0) {
      res.status(400).json({ error: 'No unread articles' });
      return;
    }

    // Get full content for each
    const fullArticles = await Promise.all(
      unread.map(a => getArticle(a.slug))
    );

    // Convert markdown to HTML
    const htmlArticles = fullArticles
      .filter((a): a is NonNullable<typeof a> => a !== null)
      .map(a => ({
        ...a,
        content: markdownToHtml(a.content)
      }));

    const epubBuffer = await generateDigestEpub(htmlArticles);

    const today = new Date().toISOString().split('T')[0];
    res.set({
      'Content-Type': 'application/epub+zip',
      'Content-Disposition': `attachment; filename="digest-${today}.epub"`
    });
    res.send(epubBuffer);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Download curated digest EPUB (specific articles)
router.post('/digest/epub', async (req: Request, res: Response) => {
  try {
    const { slugs } = req.body;

    if (!slugs || !Array.isArray(slugs) || slugs.length === 0) {
      res.status(400).json({ error: 'No articles specified' });
      return;
    }

    // Get full content for each specified article
    const fullArticles = await Promise.all(
      slugs.map((slug: string) => getArticle(slug))
    );

    // Filter out any not found and convert markdown to HTML
    const htmlArticles = fullArticles
      .filter((a): a is NonNullable<typeof a> => a !== null)
      .map(a => ({
        ...a,
        content: markdownToHtml(a.content)
      }));

    if (htmlArticles.length === 0) {
      res.status(404).json({ error: 'No valid articles found' });
      return;
    }

    const epubBuffer = await generateDigestEpub(htmlArticles);

    const today = new Date().toISOString().split('T')[0];
    res.set({
      'Content-Type': 'application/epub+zip',
      'Content-Disposition': `attachment; filename="digest-${today}.epub"`
    });
    res.send(epubBuffer);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Send digest to Kindle
router.post('/digest/kindle', async (req: Request, res: Response) => {
  try {
    const articles = await listArticles();
    const unread = articles.filter(a => !a.read);

    if (unread.length === 0) {
      res.status(400).json({ error: 'No unread articles' });
      return;
    }

    const fullArticles = await Promise.all(
      unread.map(a => getArticle(a.slug))
    );

    const htmlArticles = fullArticles
      .filter((a): a is NonNullable<typeof a> => a !== null)
      .map(a => ({
        ...a,
        content: markdownToHtml(a.content)
      }));

    const epubBuffer = await generateDigestEpub(htmlArticles);
    const today = new Date().toISOString().split('T')[0];
    await sendToKindle(epubBuffer, `digest-${today}.epub`);

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Send curated digest to Kindle (specific articles)
router.post('/digest/kindle/curated', async (req: Request, res: Response) => {
  try {
    const { slugs } = req.body;

    if (!slugs || !Array.isArray(slugs) || slugs.length === 0) {
      res.status(400).json({ error: 'No articles specified' });
      return;
    }

    const fullArticles = await Promise.all(
      slugs.map((slug: string) => getArticle(slug))
    );

    const htmlArticles = fullArticles
      .filter((a): a is NonNullable<typeof a> => a !== null)
      .map(a => ({
        ...a,
        content: markdownToHtml(a.content)
      }));

    if (htmlArticles.length === 0) {
      res.status(404).json({ error: 'No valid articles found' });
      return;
    }

    const epubBuffer = await generateDigestEpub(htmlArticles);
    const today = new Date().toISOString().split('T')[0];
    await sendToKindle(epubBuffer, `digest-${today}.epub`);

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// List folders
router.get('/folders', async (req: Request, res: Response) => {
  try {
    const folders = await getFolders();
    res.json(folders);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Create folder
router.post('/folders', async (req: Request, res: Response) => {
  try {
    const { name } = req.body;
    if (!name) {
      res.status(400).json({ error: 'Folder name required' });
      return;
    }
    const folder = await createFolder(name);
    res.json({ success: true, folder });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Get bookmarklet code
router.get('/bookmarklet', (req: Request, res: Response) => {
  const serverUrl = `${req.protocol}://${req.get('host')}`;
  const code = generateBookmarklet(serverUrl);
  res.json({ bookmarklet: code, serverUrl });
});

export default router;
