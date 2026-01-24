export function generateBookmarklet(serverUrl: string): string {
  const code = `javascript:(function(){
    var s=document.createElement('script');
    s.src='${serverUrl}/bookmarklet.js';
    document.body.appendChild(s);
  })();`;

  return code.replace(/\s+/g, ' ').trim();
}

export function generateBookmarkletScript(serverUrl: string): string {
  return `
(function() {
  var overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;top:20px;right:20px;padding:16px 24px;background:#1a1a2e;color:#fff;border-radius:8px;font-family:system-ui;z-index:999999;box-shadow:0 4px 12px rgba(0,0,0,0.3);';
  overlay.textContent = 'Saving...';
  document.body.appendChild(overlay);

  fetch('${serverUrl}/api/articles', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({
      url: location.href,
      html: document.documentElement.outerHTML,
      title: document.title
    })
  })
  .then(function(r) { return r.json(); })
  .then(function(data) {
    overlay.textContent = 'Saved!';
    overlay.style.background = '#16a34a';
    setTimeout(function() { overlay.remove(); }, 2000);
  })
  .catch(function(err) {
    overlay.textContent = 'Error: ' + err.message;
    overlay.style.background = '#dc2626';
    setTimeout(function() { overlay.remove(); }, 3000);
  });
})();
`;
}
