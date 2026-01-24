import { Readability } from '@mozilla/readability';
import { JSDOM } from 'jsdom';
import type { Article } from '../types.js';

export async function extractFromUrl(url: string): Promise<Article> {
  const response = await fetch(url);
  const html = await response.text();
  return extractFromHtml(html, url);
}

export function extractFromHtml(html: string, url: string): Article {
  const dom = new JSDOM(html, { url });
  const reader = new Readability(dom.window.document);
  const article = reader.parse();

  if (!article) {
    throw new Error('Could not extract article content');
  }

  // Count words in the text content
  const textContent = article.textContent || '';
  const wordCount = textContent
    .split(/\s+/)
    .filter(word => word.length > 0)
    .length;

  return {
    title: article.title || 'Untitled',
    author: article.byline || null,
    content: article.content || '',
    textContent: textContent || undefined,
    excerpt: article.excerpt || undefined,
    wordCount,
    url
  };
}
