/* eslint-disable @typescript-eslint/no-explicit-any */
import epubModule from 'epub-gen-memory';

const epub = (epubModule as any).default as (
  options: any,
  content: any
) => Promise<Buffer>;

// Basic CSS for proper heading and content rendering
const epubCss = `
body { font-family: serif; line-height: 1.6; }
h1 { font-size: 1.8em; margin: 1em 0 0.5em; }
h2 { font-size: 1.5em; margin: 1em 0 0.5em; }
h3 { font-size: 1.3em; margin: 1em 0 0.5em; }
h4 { font-size: 1.1em; margin: 1em 0 0.5em; }
p { margin: 0.5em 0; }
pre { background: #f4f4f4; padding: 1em; overflow-x: auto; font-family: monospace; }
code { font-family: monospace; background: #f4f4f4; padding: 0.1em 0.3em; }
blockquote { margin: 1em 0; padding-left: 1em; border-left: 3px solid #ccc; }
ul, ol { margin: 0.5em 0; padding-left: 2em; }
a { color: #0066cc; }
`;

interface ArticleWithContent {
  title: string;
  author?: string | null;
  url?: string;
  content: string;
}

export async function generateEpub(
  article: ArticleWithContent
): Promise<Buffer> {
  const options = {
    title: article.title,
    author: article.author || '',
    css: epubCss,
    tocInTOC: false,
    prependChapterTitles: false,
    appendChapterTitles: false,
    ignoreFailedDownloads: true
  };

  const authorLine = article.author ? `<p><em>By ${article.author}</em></p>\n` : '';
  const content = [
    {
      title: article.title,
      content: `<h1>${article.title}</h1>\n${authorLine}${article.content}`,
      excludeFromToc: true,
      beforeToc: true
    }
  ];

  const buffer = await epub(options, content);
  return buffer;
}

export async function generateDigestEpub(
  articles: ArticleWithContent[]
): Promise<Buffer> {
  const today = new Date().toISOString().split('T')[0];

  const options = {
    title: `Reading Digest - ${today}`,
    author: 'ReadPlay',
    css: epubCss,
    tocTitle: 'Articles',
    numberChaptersInTOC: false,
    prependChapterTitles: false,
    ignoreFailedDownloads: true
  };

  const content = articles.map((article) => ({
    title: article.title,
    content: `<h1>${article.title}</h1>\n<p><em>From: <a href="${article.url}">${article.url}</a></em></p>\n${article.content}`
  }));

  const buffer = await epub(options, content);
  return buffer;
}
