export interface Article {
  title: string;
  url: string;
  author: string | null;
  content: string;
  textContent?: string;
  excerpt?: string;
  wordCount?: number;
  publishedDate?: string | null;
  saved?: string;
  read?: boolean;
  word_count?: number;
  folder?: string;
  slug?: string;
  source?: string;  // twitter, reddit, web
}

export interface ArticleMeta {
  slug: string;
  folder: string;
  title: string;
  url: string;
  author: string | null;
  published: string | null;
  saved: string;
  read: boolean;
  word_count: number;
  progress?: Progress;
  lastAccessed?: string;  // ISO date string for decay tracking
}

export interface SaveResult {
  slug: string;
  folder: string;
  filePath: string;
}

export interface UpdateResult {
  slug: string;
  folder: string;
}

export interface Progress {
  elementIndex: number;   // index of element at top of viewport
  percent: number;        // for display
  ttsIndex?: number;      // element where TTS last stopped
}

export interface EpubOptions {
  title: string;
  author: string;
  content: Array<{
    title: string;
    data: string;
  }>;
}
