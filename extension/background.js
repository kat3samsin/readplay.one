const SERVER_URL = 'http://localhost:3000';

// Platform detection patterns
const TWITTER_PATTERN = /^https?:\/\/(twitter|x)\.com\/\w+\/status\/\d+/;
const REDDIT_PATTERN = /^https?:\/\/(www\.)?(reddit\.com|old\.reddit\.com)\/r\/\w+\/comments\//;
const YOUTUBE_PATTERN = /^https?:\/\/(www\.)?(youtube\.com\/watch|youtu\.be\/)/;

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
    } else if (YOUTUBE_PATTERN.test(url)) {
      pageData = await extractYouTube(tab.id);
    } else {
      pageData = await extractGeneric(tab.id);
    }

    if (!pageData || pageData.error) {
      throw new Error(pageData?.error || 'Could not extract content');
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

    const sourceLabel = pageData.source ? ` (${pageData.source})` : '';
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: showOverlay,
      args: [`Saved${sourceLabel}!`, '#16a34a']
    });

  } catch (error) {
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

// Generic extraction
async function extractGeneric(tabId) {
  const results = await chrome.scripting.executeScript({
    target: { tabId },
    func: getPageData
  });
  return results[0].result;
}

// YouTube extraction
async function extractYouTube(tabId) {
  const results = await chrome.scripting.executeScript({
    target: { tabId },
    func: extractYouTubeVideo
  });
  return results[0].result;
}

// ============================================
// TWITTER EXTRACTOR
// ============================================
function extractTwitterThread() {
  const url = window.location.href;

  // Get the main tweet (the one in the URL)
  const articles = document.querySelectorAll('article[data-testid="tweet"]');
  if (articles.length === 0) {
    return null;
  }

  // Extract thread author from first tweet
  const firstArticle = articles[0];
  const authorHandle = getHandle(firstArticle);
  const authorName = getName(firstArticle);

  if (!authorHandle) {
    return null;
  }

  // Collect main thread tweets (same author, consecutive, not replies to others)
  const threadTweets = [];

  for (const article of articles) {
    const handle = getHandle(article);

    // Stop if different author (we've hit the replies section)
    if (handle !== authorHandle) {
      break;
    }

    // Check if this is a reply to someone else
    const articleText = article.innerText || '';
    if (articleText.includes('Replying to') && !articleText.includes(`Replying to ${authorHandle}`)) {
      break;
    }

    // Extract tweet content
    const textEl = article.querySelector('div[data-testid="tweetText"]');
    const text = textEl?.innerText || '';

    const timeEl = article.querySelector('time[datetime]');
    const timestamp = timeEl?.getAttribute('datetime') || '';

    // Images
    const images = [];
    article.querySelectorAll('img[src*="pbs.twimg.com/media"]').forEach(img => {
      let src = img.src;
      // Get large version
      if (src.includes('name=')) {
        src = src.replace(/name=\w+/, 'name=large');
      }
      if (!images.includes(src)) {
        images.push(src);
      }
    });

    // Quote tweet
    let quote = null;
    const quoteEl = article.querySelector('div[data-testid="quoteTweet"]');
    if (quoteEl) {
      const qText = quoteEl.querySelector('div[data-testid="tweetText"]')?.innerText || '';
      const qAuthor = quoteEl.querySelector('a[role="link"]')?.textContent || '';
      quote = { author: qAuthor, text: qText };
    }

    threadTweets.push({ text, timestamp, images, quote });
  }

  if (threadTweets.length === 0) {
    return null;
  }

  // Generate markdown
  const md = generateMarkdown(authorName, authorHandle, threadTweets, url);

  return {
    url,
    source: 'twitter',
    title: `${authorName}: ${threadTweets[0].text.slice(0, 50)}...`,
    author: authorName,
    content: md,
    tweetCount: threadTweets.length
  };

  // Helper functions
  function getHandle(article) {
    const links = article.querySelectorAll('a[href^="/"]');
    for (const link of links) {
      const href = link.getAttribute('href');
      if (href && href.match(/^\/\w+$/) && !href.includes('/status/')) {
        return '@' + href.slice(1);
      }
    }
    return null;
  }

  function getName(article) {
    const userNameDiv = article.querySelector('div[data-testid="User-Name"]');
    if (userNameDiv) {
      const spans = userNameDiv.querySelectorAll('span');
      for (const span of spans) {
        const text = span.textContent?.trim();
        if (text && !text.startsWith('@') && text.length > 0) {
          return text;
        }
      }
    }
    return 'Unknown';
  }

  function generateMarkdown(name, handle, tweets, url) {
    let md = `# ${name}\n\n`;
    md += `**${handle}**\n\n`;

    if (tweets[0].timestamp) {
      const d = new Date(tweets[0].timestamp);
      md += `*${d.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}*\n\n`;
    }

    md += '---\n\n';

    tweets.forEach((t, i) => {
      if (tweets.length > 1) {
        md += `**${i + 1}/${tweets.length}**\n\n`;
      }

      md += t.text + '\n\n';

      t.images.forEach(img => {
        md += `![](${img})\n\n`;
      });

      if (t.quote) {
        md += `> **${t.quote.author}**: ${t.quote.text}\n\n`;
      }

      if (i < tweets.length - 1) {
        md += '---\n\n';
      }
    });

    md += '\n---\n\n';
    md += `[View original](${url})\n`;

    return md;
  }
}

// ============================================
// YOUTUBE EXTRACTOR
// ============================================
async function extractYouTubeVideo() {
  const url = window.location.href;

  // Helper to wait
  const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));

  // Get video title
  const title = document.querySelector('h1.ytd-video-primary-info-renderer yt-formatted-string')?.textContent?.trim()
    || document.querySelector('h1.ytd-watch-metadata yt-formatted-string')?.textContent?.trim()
    || document.querySelector('h1')?.textContent?.trim()
    || 'Untitled Video';

  // Get channel name
  const channel = document.querySelector('#channel-name a')?.textContent?.trim()
    || document.querySelector('ytd-channel-name a')?.textContent?.trim()
    || 'Unknown Channel';

  // Get description - click to expand first
  const expandBtn = document.querySelector('#expand')
    || document.querySelector('tp-yt-paper-button#expand')
    || document.querySelector('#description-inline-expander #expand');
  if (expandBtn) {
    expandBtn.click();
    await wait(300);
  }

  const descEl = document.querySelector('#description-inline-expander yt-attributed-string')
    || document.querySelector('#description-inline-expander yt-formatted-string')
    || document.querySelector('#description yt-formatted-string')
    || document.querySelector('ytd-text-inline-expander');
  const description = descEl?.textContent?.trim() || '';

  // Get publish date
  const dateEl = document.querySelector('#info-strings yt-formatted-string')
    || document.querySelector('ytd-video-primary-info-renderer #info-text');
  const publishDate = dateEl?.textContent?.trim() || '';

  // Get thumbnail from video ID (more reliable than og:image which can be playlist image)
  let thumbnail = '';
  const videoIdMatch = url.match(/[?&]v=([^&]+)/) || url.match(/youtu\.be\/([^?]+)/);
  if (videoIdMatch) {
    thumbnail = `https://img.youtube.com/vi/${videoIdMatch[1]}/maxresdefault.jpg`;
  }

  // Try to open and scrape transcript
  let transcript = '';
  try {
    // Check if transcript panel is already open
    let transcriptItems = document.querySelectorAll('ytd-transcript-segment-renderer');

    if (transcriptItems.length === 0) {
      // Try to click "Show transcript" button
      // First, look for the button in the description area
      const buttons = document.querySelectorAll('button, ytd-button-renderer');
      for (const btn of buttons) {
        const text = btn.textContent?.toLowerCase() || '';
        const ariaLabel = btn.getAttribute('aria-label')?.toLowerCase() || '';
        if (text.includes('show transcript') || ariaLabel.includes('transcript')) {
          btn.click();
          await wait(1000);
          break;
        }
      }

      // Also try the "..." menu in engagement panel
      const moreBtn = document.querySelector('ytd-menu-renderer button[aria-label="More actions"]');
      if (moreBtn && transcriptItems.length === 0) {
        moreBtn.click();
        await wait(300);

        const menuItems = document.querySelectorAll('ytd-menu-service-item-renderer');
        for (const item of menuItems) {
          if (item.textContent?.toLowerCase().includes('transcript')) {
            item.click();
            await wait(1000);
            break;
          }
        }
      }

      // Re-check for transcript items
      transcriptItems = document.querySelectorAll('ytd-transcript-segment-renderer');
    }

    if (transcriptItems.length > 0) {
      const segments = [];
      transcriptItems.forEach(item => {
        const text = item.querySelector('.segment-text')?.textContent?.trim() || '';
        if (text) {
          segments.push(text);
        }
      });
      // Join with spaces to make it readable prose
      transcript = segments.join(' ');
    }
  } catch (e) {
    // Transcript extraction failed, continue without it
  }

  // Build markdown
  let md = `# ${title}\n\n`;
  md += `**Channel:** ${channel}\n\n`;
  if (publishDate) {
    md += `**Published:** ${publishDate}\n\n`;
  }
  if (thumbnail) {
    md += `![Thumbnail](${thumbnail})\n\n`;
  }
  md += '---\n\n';

  if (description) {
    md += `## Description\n\n${description}\n\n`;
  }

  if (!transcript) {
    return { error: 'No transcript available for this video' };
  }

  md += `## Transcript\n\n${transcript}\n\n`;

  md += '---\n\n';
  md += `[Watch on YouTube](${url})\n`;

  return {
    url,
    source: 'youtube',
    title: `${channel}: ${title}`,
    author: channel,
    content: md
  };
}

// ============================================
// REDDIT EXTRACTOR
// ============================================
function extractRedditPost() {
  const url = window.location.href;

  // Try new Reddit
  let title = document.querySelector('h1')?.textContent?.trim();
  if (!title) {
    title = document.querySelector('.title.may-blank')?.textContent?.trim();
  }
  if (!title) return null;

  // Author
  let author = document.querySelector('a[href*="/user/"]')?.textContent?.replace('u/', '')?.trim() || 'Unknown';

  // Subreddit
  const match = url.match(/reddit\.com\/r\/([^\/]+)/);
  const subreddit = match ? `r/${match[1]}` : 'r/unknown';

  // Post content
  let postText = '';
  const contentEl = document.querySelector('shreddit-post [slot="text-body"]') ||
    document.querySelector('[data-click-id="text"]') ||
    document.querySelector('.usertext-body .md');
  if (contentEl) {
    postText = contentEl.innerText?.trim() || '';
  }

  // Images
  const images = [];
  document.querySelectorAll('img[src*="redd.it"], img[src*="reddit"]').forEach(img => {
    if (!img.src.includes('avatar') && !img.src.includes('icon') && img.width > 100) {
      if (!images.includes(img.src)) {
        images.push(img.src);
      }
    }
  });

  // Generate markdown (no comments per user request for simplicity)
  let md = `# ${title}\n\n`;
  md += `**Posted by u/${author}** in **${subreddit}**\n\n`;
  md += '---\n\n';

  if (postText) {
    md += postText + '\n\n';
  }

  images.forEach(img => {
    md += `![](${img})\n\n`;
  });

  md += '\n---\n\n';
  md += `[View original](${url})\n`;

  return {
    url,
    source: 'reddit',
    title: `${subreddit}: ${title}`,
    author,
    content: md
  };
}

// ============================================
// GENERIC EXTRACTOR
// ============================================
function getPageData() {
  const clone = document.documentElement.cloneNode(true);

  // Remove comment sections
  const removeSelectors = [
    '.comments', '.comment', '#comments', '[class*="comment"]',
    '.o2-post-comments', '.p2-comments'
  ];
  removeSelectors.forEach(sel => {
    try { clone.querySelectorAll(sel).forEach(el => el.remove()); } catch(e) {}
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
  const existing = document.getElementById('readplay-overlay');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.id = 'readplay-overlay';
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
