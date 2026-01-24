/* eslint-disable @typescript-eslint/no-explicit-any */
import epubModule from 'epub-gen-memory';

const epub = (epubModule as any).default as (options: any, content: any) => Promise<Buffer>;

interface ArticleWithContent {
  title: string;
  author?: string | null;
  url?: string;
  content: string;
}

export async function generateEpub(article: ArticleWithContent): Promise<Buffer> {
  const options = {
    title: article.title,
    author: article.author || 'Unknown',
  };

  const content = [
    {
      title: article.title,
      content: article.content
    }
  ];

  const buffer = await epub(options, content);
  return buffer;
}

export async function generateDigestEpub(articles: ArticleWithContent[]): Promise<Buffer> {
  const today = new Date().toISOString().split('T')[0];

  const options = {
    title: `Reading Digest - ${today}`,
    author: 'readlatr',
  };

  const content = articles.map(article => ({
    title: article.title,
    content: `<p><em>From: <a href="${article.url}">${article.url}</a></em></p>\n${article.content}`
  }));

  const buffer = await epub(options, content);
  return buffer;
}
