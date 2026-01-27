import fs from 'fs/promises';
import path from 'path';
import matter from 'gray-matter';
import slugifyModule from 'slugify';

const slugify = slugifyModule as unknown as (str: string, options?: { lower?: boolean; strict?: boolean }) => string;
import type { Article, ArticleMeta, SaveResult, UpdateResult, Progress } from '../types.js';

const READING_LIST_PATH = process.env.READING_LIST_PATH || './reading-list';

export async function ensureFolders(): Promise<void> {
  const folders = ['inbox', 'read', 'archived'];
  for (const folder of folders) {
    await fs.mkdir(path.join(READING_LIST_PATH, folder), { recursive: true });
  }
}

export function createSlug(title: string): string {
  const base = slugify(title, { lower: true, strict: true }).slice(0, 50);
  const timestamp = Date.now().toString(36);
  return `${base}-${timestamp}`;
}

export async function saveArticle(article: Article): Promise<SaveResult> {
  const slug = createSlug(article.title);
  const folder = 'inbox';
  const filePath = path.join(READING_LIST_PATH, folder, `${slug}.md`);

  // Parse and format published date if available
  let published: string | null = null;
  if (article.publishedDate) {
    try {
      published = new Date(article.publishedDate).toISOString().split('T')[0];
    } catch {
      published = null;
    }
  }

  const frontmatter = {
    title: article.title,
    url: article.url,
    author: article.author || null,
    published: published,
    saved: new Date().toISOString().split('T')[0],
    read: false,
    word_count: article.wordCount || 0,
    folder: folder
  };

  const content = matter.stringify(article.content, frontmatter);
  await fs.writeFile(filePath, content, 'utf-8');

  return { slug, folder, filePath };
}

export async function listArticles(folder: string | null = null): Promise<ArticleMeta[]> {
  const articles: ArticleMeta[] = [];
  const folders = folder ? [folder] : await getFolders();

  for (const f of folders) {
    const folderPath = path.join(READING_LIST_PATH, f);
    try {
      const files = await fs.readdir(folderPath);
      for (const file of files) {
        if (!file.endsWith('.md')) continue;

        const filePath = path.join(folderPath, file);
        const content = await fs.readFile(filePath, 'utf-8');
        const { data } = matter(content);
        const slug = file.replace('.md', '');

        articles.push({
          slug,
          folder: f,
          title: data.title as string,
          url: data.url as string,
          author: data.author as string | null,
          published: (data.published as string) || null,
          saved: data.saved as string,
          read: data.read as boolean,
          word_count: data.word_count as number,
          progress: data.progress as Progress | undefined,
          lastAccessed: (data.lastAccessed as string) || undefined
        });
      }
    } catch {
      // Folder doesn't exist, skip
    }
  }

  // Sort by saved date, newest first
  articles.sort((a, b) => new Date(b.saved).getTime() - new Date(a.saved).getTime());
  return articles;
}

export async function getArticle(slug: string): Promise<(ArticleMeta & { content: string }) | null> {
  const folders = await getFolders();

  for (const folder of folders) {
    const filePath = path.join(READING_LIST_PATH, folder, `${slug}.md`);
    try {
      const content = await fs.readFile(filePath, 'utf-8');
      const { data, content: body } = matter(content);
      return {
        slug,
        folder,
        title: data.title as string,
        url: data.url as string,
        author: data.author as string | null,
        published: (data.published as string) || null,
        saved: data.saved as string,
        read: data.read as boolean,
        word_count: data.word_count as number,
        progress: data.progress as Progress | undefined,
        lastAccessed: (data.lastAccessed as string) || undefined,
        content: body
      };
    } catch {
      // Not in this folder, continue
    }
  }

  return null;
}

interface ArticleUpdates {
  folder?: string;
  read?: boolean;
  progress?: Partial<Progress>;
  lastAccessed?: string;
}

export async function updateArticle(slug: string, updates: ArticleUpdates): Promise<UpdateResult | null> {
  const article = await getArticle(slug);
  if (!article) return null;

  const oldPath = path.join(READING_LIST_PATH, article.folder, `${slug}.md`);
  const newFolder = updates.folder || article.folder;
  const newPath = path.join(READING_LIST_PATH, newFolder, `${slug}.md`);

  // Merge progress object if provided (allows partial updates)
  let mergedProgress: Progress | undefined = article.progress;
  if (updates.progress) {
    mergedProgress = {
      ...article.progress,
      ...updates.progress
    } as Progress;
  }

  // Determine lastAccessed value
  const lastAccessed = updates.lastAccessed || article.lastAccessed;

  const frontmatter: Record<string, unknown> = {
    title: article.title,
    url: article.url,
    author: article.author,
    published: article.published,
    saved: article.saved,
    read: updates.read !== undefined ? updates.read : article.read,
    word_count: article.word_count,
    folder: newFolder
  };

  // Only include progress if it exists
  if (mergedProgress) {
    frontmatter.progress = mergedProgress;
  }

  // Only include lastAccessed if it exists
  if (lastAccessed) {
    frontmatter.lastAccessed = lastAccessed;
  }

  const content = matter.stringify(article.content, frontmatter);

  if (oldPath !== newPath) {
    await fs.unlink(oldPath);
  }
  await fs.writeFile(newPath, content, 'utf-8');

  return { slug, folder: newFolder };
}

export async function deleteArticle(slug: string): Promise<boolean> {
  const folders = await getFolders();

  for (const folder of folders) {
    const filePath = path.join(READING_LIST_PATH, folder, `${slug}.md`);
    try {
      await fs.unlink(filePath);
      return true;
    } catch {
      // Not in this folder, continue
    }
  }

  return false;
}

export async function getFolders(): Promise<string[]> {
  try {
    const entries = await fs.readdir(READING_LIST_PATH, { withFileTypes: true });
    return entries
      .filter(e => e.isDirectory())
      .map(e => e.name);
  } catch {
    return ['inbox', 'read', 'archived'];
  }
}

export async function createFolder(name: string): Promise<string> {
  const folderPath = path.join(READING_LIST_PATH, name);
  await fs.mkdir(folderPath, { recursive: true });
  return name;
}

export async function findArticleByUrl(url: string): Promise<ArticleMeta | null> {
  // Normalize URL for comparison (remove trailing slashes, etc.)
  const normalizedUrl = url.replace(/\/$/, '').toLowerCase();

  const articles = await listArticles();
  for (const article of articles) {
    const articleUrl = article.url.replace(/\/$/, '').toLowerCase();
    if (articleUrl === normalizedUrl) {
      return article;
    }
  }
  return null;
}
