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
  const doc = dom.window.document;

  // Special handling for Twitter/X URLs
  const isTwitter = /^(https?:\/\/)?(www\.)?(twitter|x)\.com/.test(url);
  if (isTwitter) {
    return extractTwitterContent(doc, url);
  }

  // Strip comments/replies before extraction
  const commentSelectors = [
    // O2/P2 specific
    '.o2-post-comments',
    '.o2-comments',
    '.o2-comment',
    '.o2-replies',
    '.o2-reply',
    '.o2-post-replies',
    '.p2-comment',
    '.p2-replies',
    // Generic comment/reply patterns
    '.comments',
    '.comment',
    '.comment-list',
    '.comment-respond',
    '#comments',
    '#respond',
    '#replies',
    '.pingback',
    '.trackback',
  ];

  for (const selector of commentSelectors) {
    try {
      doc.querySelectorAll(selector).forEach(el => el.remove());
    } catch {
      // Invalid selector, skip
    }
  }

  // Remove sections starting with "X replies" or similar headers
  doc.querySelectorAll('h1, h2, h3, h4, h5, h6').forEach(el => {
    const text = el.textContent?.toLowerCase().trim() || '';
    if (/^\d+\s*(replies|comments|reply|comment)$/.test(text) ||
        text === 'replies' || text === 'comments' ||
        text.includes('links to this thread')) {
      // Remove this element and everything in its parent container
      const parent = el.parentElement;
      if (parent && parent.tagName !== 'BODY' && parent.tagName !== 'HTML') {
        parent.remove();
      } else {
        el.remove();
      }
    }
  });

  const reader = new Readability(doc);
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

  // Extract published date - try multiple sources
  let publishedDate: string | null = null;

  // 1. Readability's publishedTime
  if (article.publishedTime) {
    publishedDate = article.publishedTime;
  }

  // 2. Common meta tags
  if (!publishedDate) {
    const metaSelectors = [
      'meta[property="article:published_time"]',
      'meta[name="date"]',
      'meta[name="pubdate"]',
      'meta[name="publishdate"]',
      'meta[name="DC.date.issued"]',
      'meta[itemprop="datePublished"]',
    ];
    for (const selector of metaSelectors) {
      const meta = doc.querySelector(selector);
      if (meta) {
        publishedDate = meta.getAttribute('content');
        if (publishedDate) break;
      }
    }
  }

  // 3. Time elements
  if (!publishedDate) {
    const timeEl = doc.querySelector('time[datetime]');
    if (timeEl) {
      publishedDate = timeEl.getAttribute('datetime');
    }
  }

  return {
    title: article.title || 'Untitled',
    author: article.byline || null,
    content: article.content || '',
    textContent: textContent || undefined,
    excerpt: article.excerpt || undefined,
    wordCount,
    publishedDate,
    url
  };
}

// Extract Twitter/X post content
function extractTwitterContent(doc: Document, url: string): Article {
  // Try to find tweet text in various selectors
  const tweetSelectors = [
    '[data-testid="tweetText"]',
    '.tweet-text',
    '.js-tweet-text-container p',
    '[data-testid="tweet"] div[lang]',
    'article div[lang]'
  ];

  let tweetText = '';
  for (const selector of tweetSelectors) {
    const el = doc.querySelector(selector);
    if (el?.textContent) {
      tweetText = el.textContent.trim();
      break;
    }
  }

  // Try to find author
  const authorSelectors = [
    '[data-testid="User-Name"] a',
    '.username',
    '.js-user-profile-link'
  ];

  let author = '';
  for (const selector of authorSelectors) {
    const el = doc.querySelector(selector);
    if (el?.textContent) {
      author = el.textContent.trim().replace('@', '');
      break;
    }
  }

  // Extract tweet ID from URL for title
  const tweetMatch = url.match(/\/status\/(\d+)/);
  const tweetId = tweetMatch ? tweetMatch[1] : '';

  // Create content HTML
  const content = tweetText
    ? `<blockquote>${escapeHtml(tweetText)}</blockquote>`
    : '<p>Tweet content could not be extracted. <a href="' + escapeHtml(url) + '" target="_blank">View on Twitter</a></p>';

  // Count words
  const wordCount = tweetText
    ? tweetText.split(/\s+/).filter(w => w.length > 0).length
    : 0;

  return {
    title: author ? `Tweet by @${author}` : (tweetId ? `Tweet ${tweetId}` : 'Twitter Post'),
    author: author || null,
    content,
    textContent: tweetText || undefined,
    excerpt: tweetText?.slice(0, 200) || undefined,
    wordCount,
    publishedDate: null,
    url
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
