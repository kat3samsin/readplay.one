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
  return {
    url: location.href,
    html: document.documentElement.outerHTML,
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
