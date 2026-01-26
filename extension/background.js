const SERVER_URL = 'http://localhost:3000';

// Platform detection patterns
const TWITTER_PATTERN = /^https?:\/\/(twitter|x)\.com\/\w+\/status\/\d+/;
const REDDIT_PATTERN = /^https?:\/\/(www\.)?(reddit\.com|old\.reddit\.com)\/r\/\w+\/comments\//;

chrome.action.onClicked.addListener(async (tab) => {
  try {
    const url = tab.url;

    // Show saving indicator
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: showOverlay,
      args: ['Saving...', '#1a1a2e']
    });

    let pageData;

    // Detect platform and use appropriate extractor
    if (TWITTER_PATTERN.test(url)) {
      pageData = await extractTwitter(tab.id);
    } else if (REDDIT_PATTERN.test(url)) {
      pageData = await extractReddit(tab.id);
    } else {
      // Default generic extraction
      pageData = await extractGeneric(tab.id);
    }

    if (!pageData) {
      throw new Error('Could not extract content');
    }

    // Send to server
    const response = await fetch(`${SERVER_URL}/api/articles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(pageData)
    });

    if (!response.ok) {
      throw new Error('Failed to save');
    }

    // Show success with source indicator
    const sourceLabel = pageData.source ? ` (${pageData.source})` : '';
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: showOverlay,
      args: [`Saved${sourceLabel}!`, '#16a34a']
    });

  } catch (error) {
    // Show error
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: showOverlay,
      args: ['Error: ' + error.message, '#dc2626']
    });
  }
});

// Twitter extraction
async function extractTwitter(tabId) {
  const results = await chrome.scripting.executeScript({
    target: { tabId },
    func: extractTwitterThread
  });
  return results[0].result;
}

// Reddit extraction
async function extractReddit(tabId) {
  const results = await chrome.scripting.executeScript({
    target: { tabId },
    func: extractRedditPost
  });
  return results[0].result;
}

// Generic page extraction
async function extractGeneric(tabId) {
  const results = await chrome.scripting.executeScript({
    target: { tabId },
    func: getPageData
  });
  return results[0].result;
}

// ============================================
// TWITTER EXTRACTOR (injected into page)
// ============================================
function extractTwitterThread() {
  const url = window.location.href;

  // Get all tweet articles
  const articles = document.querySelectorAll('article[data-testid="tweet"]');
  if (articles.length === 0) {
    return null;
  }

  const tweets = [];
  let threadAuthorHandle = null;

  articles.forEach((article, index) => {
    const tweet = extractTweet(article);
    if (!tweet) return;

    // First tweet = thread author
    if (index === 0) {
      threadAuthorHandle = tweet.author.handle;
    }

    tweet.isThreadAuthor = tweet.author.handle === threadAuthorHandle;
    tweets.push(tweet);
  });

  // Filter to thread author's tweets only (the actual thread)
  const threadTweets = tweets.filter(t => t.isThreadAuthor);

  // Generate markdown
  const markdown = generateTwitterMarkdown(threadTweets, url);
  const firstTweet = threadTweets[0];

  return {
    url,
    source: 'twitter',
    title: `${firstTweet?.author.name || 'Thread'}: ${truncate(firstTweet?.text || '', 60)}`,
    author: firstTweet?.author.name || 'Unknown',
    content: markdown,
    tweetCount: threadTweets.length
  };

  function extractTweet(article) {
    try {
      // Author info
      const userNameEl = article.querySelector('div[data-testid="User-Name"]');
      const authorName = userNameEl?.querySelector('span')?.textContent || '';

      // Handle is in an anchor with href starting with /
      const handleLink = userNameEl?.querySelector('a[href^="/"]');
      const authorHandle = handleLink?.getAttribute('href')?.replace('/', '@') || '';

      // Avatar
      const avatarImg = article.querySelector('img[src*="profile_images"]');
      const avatar = avatarImg?.src || '';

      // Tweet text
      const textEl = article.querySelector('div[data-testid="tweetText"]');
      const text = textEl?.textContent || '';

      // Timestamp
      const timeEl = article.querySelector('time[datetime]');
      const timestamp = timeEl?.getAttribute('datetime') || '';

      // Images
      const images = [];
      article.querySelectorAll('img[src*="pbs.twimg.com/media"]').forEach(img => {
        let src = img.src;
        if (src.includes('?')) {
          src = src.split('?')[0] + '?format=jpg&name=large';
        }
        images.push(src);
      });

      // Quote tweet
      let quoteTweet = null;
      const quoteEl = article.querySelector('div[data-testid="quoteTweet"]');
      if (quoteEl) {
        const quoteText = quoteEl.querySelector('div[data-testid="tweetText"]')?.textContent || '';
        const quoteAuthor = quoteEl.querySelector('span')?.textContent || '';
        quoteTweet = { author: quoteAuthor, text: quoteText };
      }

      return {
        author: { name: authorName, handle: authorHandle, avatar },
        text,
        timestamp,
        images,
        quoteTweet,
        isThreadAuthor: false
      };
    } catch (e) {
      return null;
    }
  }

  function generateTwitterMarkdown(tweets, url) {
    if (tweets.length === 0) return '';

    const first = tweets[0];
    let md = '';

    md += `# ${first.author.name}\n\n`;
    md += `**${first.author.handle}**\n\n`;

    if (first.timestamp) {
      const date = new Date(first.timestamp);
      md += `*${date.toLocaleDateString('en-US', {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit'
      })}*\n\n`;
    }

    md += '---\n\n';

    tweets.forEach((tweet, index) => {
      if (tweets.length > 1) {
        md += `**${index + 1}/${tweets.length}**\n\n`;
      }
      md += `${tweet.text}\n\n`;
      tweet.images.forEach(img => { md += `![](${img})\n\n`; });
      if (tweet.quoteTweet) {
        md += `> **${tweet.quoteTweet.author}**: ${tweet.quoteTweet.text}\n\n`;
      }
      if (index < tweets.length - 1) md += '---\n\n';
    });

    md += '\n---\n\n';
    md += `[View original thread](${url})\n`;
    return md;
  }

  function truncate(str, len) {
    return str.length <= len ? str : str.slice(0, len).trim() + '...';
  }
}

// ============================================
// REDDIT EXTRACTOR (injected into page)
// ============================================
function extractRedditPost() {
  const url = window.location.href;

  // Try new Reddit UI first
  let result = extractNewReddit();
  if (!result) {
    result = extractOldReddit();
  }

  if (!result) return null;

  return {
    url,
    source: 'reddit',
    ...result
  };

  function extractNewReddit() {
    const titleEl = document.querySelector('h1[id^="post-title"]') ||
      document.querySelector('shreddit-post h1') ||
      document.querySelector('[data-testid="post-title"]') ||
      document.querySelector('h1');

    if (!titleEl) return null;

    const title = titleEl.textContent?.trim() || '';

    const authorEl = document.querySelector('shreddit-post [data-testid="post_author_link"]') ||
      document.querySelector('a[href*="/user/"]');
    const author = authorEl?.textContent?.replace('u/', '')?.trim() || 'Unknown';

    const subredditEl = document.querySelector('shreddit-post a[href*="/r/"]') ||
      document.querySelector('a[data-testid="subreddit-name"]');
    const subreddit = subredditEl?.textContent?.trim() || extractSubredditFromUrl(url);

    const contentEl = document.querySelector('shreddit-post [slot="text-body"]') ||
      document.querySelector('[data-testid="post-content"]') ||
      document.querySelector('.RichTextJSON-root');
    const postText = contentEl?.textContent?.trim() || '';

    const images = [];
    document.querySelectorAll('shreddit-post img[src*="redd.it"]').forEach(img => {
      if (!img.src.includes('avatar')) images.push(img.src);
    });

    const comments = extractRedditComments(author);
    const markdown = generateRedditMarkdown({ title, author, subreddit, postText, images, comments }, url);

    return {
      title: `${subreddit}: ${title}`,
      author,
      content: markdown,
      commentCount: comments.length
    };
  }

  function extractOldReddit() {
    const titleEl = document.querySelector('.title.may-blank') || document.querySelector('a.title');
    if (!titleEl) return null;

    const title = titleEl.textContent?.trim() || '';
    const authorEl = document.querySelector('.author');
    const author = authorEl?.textContent?.trim() || 'Unknown';
    const subreddit = extractSubredditFromUrl(url);

    const contentEl = document.querySelector('.usertext-body .md');
    const postText = contentEl?.textContent?.trim() || '';

    const images = [];
    const comments = extractRedditComments(author);
    const markdown = generateRedditMarkdown({ title, author, subreddit, postText, images, comments }, url);

    return {
      title: `${subreddit}: ${title}`,
      author,
      content: markdown,
      commentCount: comments.length
    };
  }

  function extractRedditComments(postAuthor) {
    const comments = [];
    const maxComments = 15;

    // New Reddit
    const commentEls = document.querySelectorAll('shreddit-comment');
    if (commentEls.length > 0) {
      let count = 0;
      commentEls.forEach(el => {
        if (count >= maxComments) return;
        const depth = parseInt(el.getAttribute('depth') || '0');
        if (depth > 0) return;

        const authorEl = el.querySelector('a[href*="/user/"]');
        const author = authorEl?.textContent?.replace('u/', '')?.trim() || '[deleted]';
        const contentEl = el.querySelector('[slot="comment"]') || el.querySelector('p');
        const text = contentEl?.textContent?.trim() || '';

        if (text) {
          comments.push({ author, text, isOP: author === postAuthor });
          count++;
        }
      });
    } else {
      // Old Reddit
      document.querySelectorAll('.comment').forEach(el => {
        if (comments.length >= maxComments) return;
        if (el.closest('.child')) return;

        const authorEl = el.querySelector('.author');
        const author = authorEl?.textContent?.trim() || '[deleted]';
        const contentEl = el.querySelector('.usertext-body .md');
        const text = contentEl?.textContent?.trim() || '';

        if (text) {
          comments.push({ author, text, isOP: author === postAuthor });
        }
      });
    }

    return comments;
  }

  function extractSubredditFromUrl(url) {
    const match = url.match(/reddit\.com\/r\/([^\/]+)/);
    return match ? `r/${match[1]}` : 'r/unknown';
  }

  function generateRedditMarkdown(data, url) {
    let md = '';
    md += `# ${data.title}\n\n`;
    md += `**Posted by u/${data.author}** in **${data.subreddit}**\n\n`;
    md += '---\n\n';

    if (data.postText) md += `${data.postText}\n\n`;
    data.images.forEach(img => { md += `![](${img})\n\n`; });

    if (data.comments.length > 0) {
      md += '---\n\n';
      md += `## Top Comments (${data.comments.length})\n\n`;
      data.comments.forEach(c => {
        const opBadge = c.isOP ? ' **[OP]**' : '';
        md += `**u/${c.author}**${opBadge}:\n`;
        md += `> ${c.text.split('\n').join('\n> ')}\n\n`;
      });
    }

    md += '\n---\n\n';
    md += `[View original post](${url})\n`;
    return md;
  }
}

// ============================================
// GENERIC EXTRACTOR (original functionality)
// ============================================
function getPageData() {
  const clone = document.documentElement.cloneNode(true);

  const removeSelectors = [
    '.o2-post-comments', '.o2-comments', '.o2-comment', '.o2-replies',
    '.o2-reply', '.o2-post-replies', '.p2-comments', '.p2-comment',
    '.p2-replies', '.comments', '.comment', '.comment-list',
    '.comment-respond', '#comments', '#respond', '#replies',
    '.pingback', '.trackback', '[class*="comment"]', '[class*="replies"]',
  ];

  removeSelectors.forEach(selector => {
    try {
      clone.querySelectorAll(selector).forEach(el => el.remove());
    } catch (e) {}
  });

  clone.querySelectorAll('h1, h2, h3, h4, h5, h6').forEach(el => {
    const text = el.textContent?.toLowerCase().trim() || '';
    if (/^\d+\s*(replies|comments|reply|comment)$/.test(text) ||
        text === 'replies' || text === 'comments' ||
        text.includes('links to this thread')) {
      const parent = el.parentElement;
      if (parent && parent.tagName !== 'BODY' && parent.tagName !== 'HTML') {
        parent.remove();
      } else {
        el.remove();
      }
    }
  });

  return {
    url: location.href,
    html: clone.outerHTML,
    title: document.title
  };
}

// ============================================
// UI OVERLAY
// ============================================
function showOverlay(message, color) {
  const existing = document.getElementById('sqrl-overlay');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.id = 'sqrl-overlay';
  overlay.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    padding: 16px 24px;
    background: ${color};
    color: #fff;
    border-radius: 8px;
    font-family: system-ui, -apple-system, sans-serif;
    font-size: 14px;
    font-weight: 500;
    z-index: 2147483647;
    box-shadow: 0 4px 12px rgba(0,0,0,0.3);
    transition: opacity 0.3s;
  `;
  overlay.textContent = message;
  document.body.appendChild(overlay);

  if (color !== '#1a1a2e') {
    setTimeout(() => {
      overlay.style.opacity = '0';
      setTimeout(() => overlay.remove(), 300);
    }, 2000);
  }
}
