const SERVER_URL = 'http://localhost:3000';

chrome.action.onClicked.addListener(async (tab) => {
  try {
    // Inject content script to get page HTML
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: getPageData
    });

    const pageData = results[0].result;

    // Show saving indicator
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: showOverlay,
      args: ['Saving...', '#1a1a2e']
    });

    // Send to server
    const response = await fetch(`${SERVER_URL}/api/articles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(pageData)
    });

    if (!response.ok) {
      throw new Error('Failed to save');
    }

    // Show success
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: showOverlay,
      args: ['Saved!', '#16a34a']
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

function getPageData() {
  // Clone the document to avoid modifying the actual page
  const clone = document.documentElement.cloneNode(true);

  // Remove comments/replies sections (P2/O2 and generic)
  const removeSelectors = [
    '.o2-post-comments',
    '.o2-comments',
    '.o2-comment',
    '.o2-replies',
    '.o2-reply',
    '.o2-post-replies',
    '.p2-comments',
    '.p2-comment',
    '.p2-replies',
    '.comments',
    '.comment',
    '.comment-list',
    '.comment-respond',
    '#comments',
    '#respond',
    '#replies',
    '.pingback',
    '.trackback',
    '[class*="comment"]',
    '[class*="replies"]',
  ];

  removeSelectors.forEach(selector => {
    try {
      clone.querySelectorAll(selector).forEach(el => el.remove());
    } catch (e) {
      // Invalid selector, skip
    }
  });

  // Remove "X replies" / "X comments" headers and their containers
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

function showOverlay(message, color) {
  // Remove existing overlay
  const existing = document.getElementById('readlater-overlay');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.id = 'readlater-overlay';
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

  // Auto-remove after 2 seconds (for success/error states)
  if (color !== '#1a1a2e') {
    setTimeout(() => {
      overlay.style.opacity = '0';
      setTimeout(() => overlay.remove(), 300);
    }, 2000);
  }
}
