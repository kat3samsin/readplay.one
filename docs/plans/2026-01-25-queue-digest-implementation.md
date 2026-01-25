# Queue & Digest Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add a queue drawer for curated article selection with TTS digest playback, EPUB download, and Kindle delivery.

**Architecture:** Queue state lives in localStorage (slugs only). Drawer slides from right. TTS fetches articles via existing API and chains playback using Web Speech API. Backend gets two new POST endpoints accepting slug arrays for digest operations.

**Tech Stack:** Vanilla JS (no framework), Web Speech API, localStorage, Express/TypeScript backend

---

## Task 1: Queue Drawer HTML Structure

**Files:**
- Modify: `public/index.html:117-118` (before closing main tag)

**Step 1: Add queue toggle button to header**

In `public/index.html`, find the `.list-header` div and add a queue button after the search/theme wrapper:

```html
<button id="queue-toggle" class="queue-toggle-btn" title="Queue">
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
    <line x1="8" y1="6" x2="21" y2="6"/>
    <line x1="8" y1="12" x2="21" y2="12"/>
    <line x1="8" y1="18" x2="21" y2="18"/>
    <line x1="3" y1="6" x2="3.01" y2="6"/>
    <line x1="3" y1="12" x2="3.01" y2="12"/>
    <line x1="3" y1="18" x2="3.01" y2="18"/>
  </svg>
  <span id="queue-badge" class="queue-badge hidden">0</span>
</button>
```

**Step 2: Add queue drawer markup**

After the `</main>` closing tag in `public/index.html`, add:

```html
<!-- Queue Drawer -->
<aside id="queue-drawer" class="queue-drawer hidden">
  <div class="queue-header">
    <h3>Queue <span id="queue-count">(0)</span></h3>
    <button id="queue-close" class="queue-close-btn" aria-label="Close queue">&times;</button>
  </div>

  <div id="queue-list" class="queue-list">
    <div class="queue-empty">No articles in queue. Click + on articles to add them.</div>
  </div>

  <div id="queue-actions" class="queue-actions">
    <button id="queue-play" class="queue-action-btn primary" disabled>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21"/></svg>
      Play
    </button>
    <button id="queue-epub" class="queue-action-btn" disabled>EPUB</button>
    <button id="queue-kindle" class="queue-action-btn" disabled>Kindle</button>
    <button id="queue-clear" class="queue-action-btn danger" disabled>Clear</button>
  </div>

  <!-- Now Playing state (hidden by default) -->
  <div id="queue-player" class="queue-player hidden">
    <div class="queue-player-info">
      <span id="queue-now-playing">Now playing...</span>
    </div>
    <div class="queue-player-controls">
      <button id="queue-player-play" class="audio-btn hidden">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21"/></svg>
      </button>
      <button id="queue-player-pause" class="audio-btn">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>
      </button>
      <button id="queue-player-skip" class="audio-btn secondary">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 4 15 12 5 20"/><line x1="19" y1="5" x2="19" y2="19" stroke="currentColor" stroke-width="2"/></svg>
      </button>
      <button id="queue-player-stop" class="audio-btn secondary">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12"/></svg>
      </button>
    </div>
  </div>

  <div id="queue-settings" class="queue-settings">
    <label>
      <input type="checkbox" id="queue-auto-advance" checked>
      Auto-advance
    </label>
    <label>
      <input type="checkbox" id="queue-announce-title" checked>
      Announce titles
    </label>
  </div>
</aside>
```

**Step 3: Commit**

```bash
git add public/index.html
git commit -m "feat: add queue drawer HTML structure"
```

---

## Task 2: Queue Drawer CSS

**Files:**
- Modify: `public/styles.css` (append at end)

**Step 1: Add queue drawer styles**

Append to `public/styles.css`:

```css
/* Queue Drawer */
.queue-toggle-btn {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0.5rem;
  background: none;
  border: 1px solid var(--color-border);
  border-radius: 0.25rem;
  color: var(--color-text-secondary);
  cursor: pointer;
  transition: all 0.15s;
}

.queue-toggle-btn:hover {
  border-color: var(--color-accent);
  color: var(--color-accent);
}

.queue-badge {
  position: absolute;
  top: -6px;
  right: -6px;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  background: var(--color-accent);
  color: var(--color-bg);
  font-size: 0.6875rem;
  font-weight: 600;
  border-radius: 9px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.queue-badge.hidden {
  display: none;
}

.queue-badge.pulse {
  animation: badge-pulse 0.3s ease-out;
}

@keyframes badge-pulse {
  0% { transform: scale(1); }
  50% { transform: scale(1.3); }
  100% { transform: scale(1); }
}

.queue-drawer {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  width: 320px;
  background: var(--color-surface);
  border-left: 1px solid var(--color-border);
  display: flex;
  flex-direction: column;
  z-index: 150;
  transform: translateX(100%);
  transition: transform 0.3s ease;
}

.queue-drawer:not(.hidden) {
  transform: translateX(0);
}

.queue-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem 1.25rem;
  border-bottom: 1px solid var(--color-border);
}

.queue-header h3 {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--color-text-primary);
}

.queue-header #queue-count {
  color: var(--color-text-secondary);
  font-weight: 400;
}

.queue-close-btn {
  background: none;
  border: none;
  font-size: 1.5rem;
  color: var(--color-text-secondary);
  cursor: pointer;
  line-height: 1;
  padding: 0.25rem;
}

.queue-close-btn:hover {
  color: var(--color-text-primary);
}

.queue-list {
  flex: 1;
  overflow-y: auto;
  padding: 0.75rem;
}

.queue-empty {
  text-align: center;
  padding: 2rem 1rem;
  color: var(--color-text-secondary);
  font-size: 0.8125rem;
}

.queue-item {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem;
  background: var(--color-bg);
  border: 1px solid var(--color-border);
  border-radius: 0.375rem;
  margin-bottom: 0.5rem;
  cursor: grab;
  transition: all 0.15s;
}

.queue-item:hover {
  border-color: var(--color-accent);
}

.queue-item.playing {
  border-color: var(--color-accent);
  background: var(--color-surface);
}

.queue-item.dragging {
  opacity: 0.5;
}

.queue-item-drag {
  color: var(--color-text-secondary);
  cursor: grab;
}

.queue-item-info {
  flex: 1;
  min-width: 0;
}

.queue-item-title {
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--color-text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.queue-item-meta {
  font-size: 0.6875rem;
  color: var(--color-text-secondary);
}

.queue-item-remove {
  background: none;
  border: none;
  color: var(--color-text-secondary);
  cursor: pointer;
  padding: 0.25rem;
  font-size: 1rem;
  line-height: 1;
  border-radius: 0.25rem;
}

.queue-item-remove:hover {
  background: var(--color-danger);
  color: white;
}

.queue-actions {
  display: flex;
  gap: 0.5rem;
  padding: 1rem 1.25rem;
  border-top: 1px solid var(--color-border);
}

.queue-action-btn {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.375rem;
  padding: 0.625rem 0.75rem;
  background: var(--color-bg);
  border: 1px solid var(--color-border);
  border-radius: 0.25rem;
  color: var(--color-text-primary);
  cursor: pointer;
  font-family: var(--font-sans);
  font-size: 0.75rem;
  font-weight: 500;
  transition: all 0.15s;
}

.queue-action-btn:hover:not(:disabled) {
  border-color: var(--color-accent);
  color: var(--color-accent);
}

.queue-action-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.queue-action-btn.primary {
  background: var(--color-accent);
  border-color: var(--color-accent);
  color: var(--color-bg);
}

.queue-action-btn.primary:hover:not(:disabled) {
  background: var(--color-accent-hover);
  border-color: var(--color-accent-hover);
  color: var(--color-bg);
}

.queue-action-btn.danger:hover:not(:disabled) {
  border-color: var(--color-danger);
  color: var(--color-danger);
}

.queue-player {
  padding: 0.75rem 1.25rem;
  border-top: 1px solid var(--color-border);
  background: var(--color-bg);
}

.queue-player.hidden {
  display: none;
}

.queue-player-info {
  font-size: 0.75rem;
  color: var(--color-text-secondary);
  margin-bottom: 0.5rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.queue-player-controls {
  display: flex;
  gap: 0.5rem;
  justify-content: center;
}

.queue-player-controls .audio-btn.secondary {
  background: var(--color-surface);
  color: var(--color-text-secondary);
  border: 1px solid var(--color-border);
}

.queue-player-controls .audio-btn.secondary:hover {
  border-color: var(--color-accent);
  color: var(--color-accent);
}

.queue-settings {
  padding: 0.75rem 1.25rem;
  border-top: 1px solid var(--color-border);
  display: flex;
  gap: 1rem;
  font-size: 0.75rem;
  color: var(--color-text-secondary);
}

.queue-settings label {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  cursor: pointer;
}

.queue-settings input[type="checkbox"] {
  accent-color: var(--color-accent);
}

/* Add-to-queue button on article cards */
.add-to-queue-btn {
  padding: 0.375rem 0.5rem;
  background: none;
  border: 1px solid var(--color-border);
  border-radius: 0.25rem;
  color: var(--color-text-secondary);
  cursor: pointer;
  font-size: 0.875rem;
  line-height: 1;
  transition: all 0.15s;
}

.add-to-queue-btn:hover {
  border-color: var(--color-accent);
  color: var(--color-accent);
}

.add-to-queue-btn.in-queue {
  background: var(--color-accent);
  border-color: var(--color-accent);
  color: var(--color-bg);
}

@media (max-width: 768px) {
  .queue-drawer {
    width: 100%;
  }
}
```

**Step 2: Commit**

```bash
git add public/styles.css
git commit -m "feat: add queue drawer styles"
```

---

## Task 3: Queue State Management

**Files:**
- Modify: `public/app.js` (add queue module)

**Step 1: Add queue state and localStorage sync**

At the top of `public/app.js`, after the existing state variables (around line 7), add:

```javascript
// Queue state
let queue = [];
let queueSettings = {
  autoAdvance: true,
  announceTitle: true
};

// Load queue from localStorage
function loadQueue() {
  try {
    const stored = localStorage.getItem('sqrl-queue');
    if (stored) {
      const data = JSON.parse(stored);
      queue = data.items || [];
      queueSettings = { ...queueSettings, ...data.settings };
    }
  } catch (e) {
    console.error('Failed to load queue:', e);
    queue = [];
  }
}

// Save queue to localStorage
function saveQueue() {
  localStorage.setItem('sqrl-queue', JSON.stringify({
    items: queue,
    settings: queueSettings
  }));
}
```

**Step 2: Add queue manipulation functions**

After the save/load functions, add:

```javascript
// Add article to queue
function addToQueue(slug) {
  if (!queue.includes(slug)) {
    queue.push(slug);
    saveQueue();
    updateQueueUI();
    pulseBadge();
  }
}

// Remove article from queue
function removeFromQueue(slug) {
  const index = queue.indexOf(slug);
  if (index !== -1) {
    queue.splice(index, 1);
    saveQueue();
    updateQueueUI();
  }
}

// Toggle article in queue
function toggleQueue(slug) {
  if (queue.includes(slug)) {
    removeFromQueue(slug);
  } else {
    addToQueue(slug);
  }
}

// Clear entire queue
function clearQueue() {
  queue = [];
  saveQueue();
  updateQueueUI();
}

// Reorder queue
function reorderQueue(fromIndex, toIndex) {
  const [item] = queue.splice(fromIndex, 1);
  queue.splice(toIndex, 0, item);
  saveQueue();
  updateQueueUI();
}

// Pulse the badge animation
function pulseBadge() {
  const badge = document.getElementById('queue-badge');
  if (badge) {
    badge.classList.remove('pulse');
    void badge.offsetWidth; // Trigger reflow
    badge.classList.add('pulse');
  }
}
```

**Step 3: Commit**

```bash
git add public/app.js
git commit -m "feat: add queue state management with localStorage"
```

---

## Task 4: Queue UI Rendering

**Files:**
- Modify: `public/app.js`

**Step 1: Add queue UI update function**

After the queue manipulation functions, add:

```javascript
// Update all queue UI elements
function updateQueueUI() {
  updateQueueBadge();
  updateQueueDrawer();
  updateQueueButtons();
  updateArticleQueueButtons();
}

// Update badge count
function updateQueueBadge() {
  const badge = document.getElementById('queue-badge');
  const count = document.getElementById('queue-count');

  if (badge) {
    badge.textContent = queue.length;
    badge.classList.toggle('hidden', queue.length === 0);
  }
  if (count) {
    count.textContent = `(${queue.length})`;
  }
}

// Update queue drawer list
function updateQueueDrawer() {
  const list = document.getElementById('queue-list');
  if (!list) return;

  if (queue.length === 0) {
    list.innerHTML = '<div class="queue-empty">No articles in queue. Click + on articles to add them.</div>';
    return;
  }

  // Get article data for queued items
  const queuedArticles = queue.map(slug => articles.find(a => a.slug === slug)).filter(Boolean);

  list.innerHTML = queuedArticles.map((article, index) => {
    const domain = new URL(article.url).hostname.replace('www.', '');
    const readTime = Math.ceil(article.word_count / 200);
    return `
      <div class="queue-item" data-slug="${article.slug}" data-index="${index}" draggable="true">
        <span class="queue-item-drag">☰</span>
        <div class="queue-item-info">
          <div class="queue-item-title">${escapeHtml(article.title)}</div>
          <div class="queue-item-meta">${domain} · ${readTime} min</div>
        </div>
        <button class="queue-item-remove" data-slug="${article.slug}" aria-label="Remove from queue">&times;</button>
      </div>
    `;
  }).join('');

  // Add event listeners for remove buttons
  list.querySelectorAll('.queue-item-remove').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      removeFromQueue(btn.dataset.slug);
    });
  });

  // Add drag-and-drop handlers
  setupQueueDragDrop();
}

// Update queue action buttons disabled state
function updateQueueButtons() {
  const hasItems = queue.length > 0;
  document.getElementById('queue-play')?.toggleAttribute('disabled', !hasItems);
  document.getElementById('queue-epub')?.toggleAttribute('disabled', !hasItems);
  document.getElementById('queue-kindle')?.toggleAttribute('disabled', !hasItems);
  document.getElementById('queue-clear')?.toggleAttribute('disabled', !hasItems);
}

// Update add-to-queue buttons on article cards
function updateArticleQueueButtons() {
  document.querySelectorAll('.add-to-queue-btn').forEach(btn => {
    const slug = btn.dataset.slug;
    const inQueue = queue.includes(slug);
    btn.textContent = inQueue ? '✓' : '+';
    btn.classList.toggle('in-queue', inQueue);
    btn.title = inQueue ? 'Remove from queue' : 'Add to queue';
  });
}
```

**Step 2: Commit**

```bash
git add public/app.js
git commit -m "feat: add queue UI rendering functions"
```

---

## Task 5: Add Queue Button to Article Cards

**Files:**
- Modify: `public/app.js:171-215` (renderArticles function)

**Step 1: Add queue button to article card template**

In the `renderArticles` function, find the `.article-actions` div in the template (around line 198). Add the queue button before the archive button:

```javascript
<div class="article-actions">
  <button class="add-to-queue-btn" data-slug="${a.slug}" title="Add to queue">+</button>
  <button class="icon-btn archive-btn" ...>
```

**Step 2: Add click handler for queue buttons**

After the delete handlers loop (around line 267), add:

```javascript
// Add queue button handlers
articleList.querySelectorAll('.add-to-queue-btn').forEach(btn => {
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    toggleQueue(btn.dataset.slug);
  });
});
```

**Step 3: Call updateArticleQueueButtons after render**

At the end of `renderArticles`, add:

```javascript
updateArticleQueueButtons();
```

**Step 4: Commit**

```bash
git add public/app.js
git commit -m "feat: add queue toggle button to article cards"
```

---

## Task 6: Queue Drawer Toggle and Event Handlers

**Files:**
- Modify: `public/app.js`

**Step 1: Add drawer toggle function**

After the queue UI functions, add:

```javascript
// Toggle queue drawer visibility
function toggleQueueDrawer() {
  const drawer = document.getElementById('queue-drawer');
  drawer?.classList.toggle('hidden');
}

// Close queue drawer
function closeQueueDrawer() {
  document.getElementById('queue-drawer')?.classList.add('hidden');
}
```

**Step 2: Setup queue event listeners**

In the `setupEventListeners` function, add:

```javascript
// Queue drawer toggle
document.getElementById('queue-toggle')?.addEventListener('click', toggleQueueDrawer);
document.getElementById('queue-close')?.addEventListener('click', closeQueueDrawer);

// Queue actions
document.getElementById('queue-clear')?.addEventListener('click', () => {
  if (confirm('Clear all items from queue?')) {
    clearQueue();
  }
});

document.getElementById('queue-epub')?.addEventListener('click', downloadQueueEpub);
document.getElementById('queue-kindle')?.addEventListener('click', sendQueueToKindle);
document.getElementById('queue-play')?.addEventListener('click', startQueuePlayback);

// Queue settings
document.getElementById('queue-auto-advance')?.addEventListener('change', (e) => {
  queueSettings.autoAdvance = e.target.checked;
  saveQueue();
});

document.getElementById('queue-announce-title')?.addEventListener('change', (e) => {
  queueSettings.announceTitle = e.target.checked;
  saveQueue();
});

// Close drawer on escape
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeQueueDrawer();
  }
});
```

**Step 3: Initialize queue on load**

In the `init` function, add after existing initialization:

```javascript
loadQueue();
updateQueueUI();

// Restore settings checkboxes
const autoAdvanceEl = document.getElementById('queue-auto-advance');
const announceTitleEl = document.getElementById('queue-announce-title');
if (autoAdvanceEl) autoAdvanceEl.checked = queueSettings.autoAdvance;
if (announceTitleEl) announceTitleEl.checked = queueSettings.announceTitle;
```

**Step 4: Commit**

```bash
git add public/app.js
git commit -m "feat: add queue drawer toggle and event handlers"
```

---

## Task 7: Queue Drag and Drop

**Files:**
- Modify: `public/app.js`

**Step 1: Add drag-drop setup function**

After the queue UI functions, add:

```javascript
// Setup drag and drop for queue items
function setupQueueDragDrop() {
  const list = document.getElementById('queue-list');
  if (!list) return;

  let draggedItem = null;
  let draggedIndex = -1;

  list.querySelectorAll('.queue-item').forEach(item => {
    item.addEventListener('dragstart', (e) => {
      draggedItem = item;
      draggedIndex = parseInt(item.dataset.index);
      item.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
    });

    item.addEventListener('dragend', () => {
      item.classList.remove('dragging');
      draggedItem = null;
      draggedIndex = -1;
    });

    item.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
    });

    item.addEventListener('drop', (e) => {
      e.preventDefault();
      const targetIndex = parseInt(item.dataset.index);
      if (draggedIndex !== -1 && draggedIndex !== targetIndex) {
        reorderQueue(draggedIndex, targetIndex);
      }
    });
  });
}
```

**Step 2: Commit**

```bash
git add public/app.js
git commit -m "feat: add drag-and-drop reordering for queue"
```

---

## Task 8: Backend - Curated Digest Endpoints

**Files:**
- Modify: `src/routes/api.ts:216-283`

**Step 1: Add POST endpoint for curated EPUB digest**

After the existing `GET /digest/epub` route (around line 251), add:

```typescript
// Download curated digest EPUB (specific articles)
router.post('/digest/epub', async (req: Request, res: Response) => {
  try {
    const { slugs } = req.body;

    if (!slugs || !Array.isArray(slugs) || slugs.length === 0) {
      res.status(400).json({ error: 'No articles specified' });
      return;
    }

    // Get full content for each specified article
    const fullArticles = await Promise.all(
      slugs.map((slug: string) => getArticle(slug))
    );

    // Filter out any not found and convert markdown to HTML
    const htmlArticles = fullArticles
      .filter((a): a is NonNullable<typeof a> => a !== null)
      .map(a => ({
        ...a,
        content: markdownToHtml(a.content)
      }));

    if (htmlArticles.length === 0) {
      res.status(404).json({ error: 'No valid articles found' });
      return;
    }

    const epubBuffer = await generateDigestEpub(htmlArticles);

    const today = new Date().toISOString().split('T')[0];
    res.set({
      'Content-Type': 'application/epub+zip',
      'Content-Disposition': `attachment; filename="digest-${today}.epub"`
    });
    res.send(epubBuffer);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});
```

**Step 2: Add POST endpoint for curated Kindle digest**

After the curated EPUB route, add:

```typescript
// Send curated digest to Kindle (specific articles)
router.post('/digest/kindle/curated', async (req: Request, res: Response) => {
  try {
    const { slugs } = req.body;

    if (!slugs || !Array.isArray(slugs) || slugs.length === 0) {
      res.status(400).json({ error: 'No articles specified' });
      return;
    }

    const fullArticles = await Promise.all(
      slugs.map((slug: string) => getArticle(slug))
    );

    const htmlArticles = fullArticles
      .filter((a): a is NonNullable<typeof a> => a !== null)
      .map(a => ({
        ...a,
        content: markdownToHtml(a.content)
      }));

    if (htmlArticles.length === 0) {
      res.status(404).json({ error: 'No valid articles found' });
      return;
    }

    const epubBuffer = await generateDigestEpub(htmlArticles);
    const today = new Date().toISOString().split('T')[0];
    await sendToKindle(epubBuffer, `digest-${today}.epub`);

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});
```

**Step 3: Commit**

```bash
git add src/routes/api.ts
git commit -m "feat: add POST endpoints for curated digest EPUB and Kindle"
```

---

## Task 9: Queue EPUB and Kindle Functions

**Files:**
- Modify: `public/app.js`

**Step 1: Add EPUB download function**

After the queue event setup code, add:

```javascript
// Download queue as EPUB
async function downloadQueueEpub() {
  if (queue.length === 0) return;

  const btn = document.getElementById('queue-epub');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Generating...';
  }

  try {
    const response = await fetch('/api/digest/epub', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slugs: queue })
    });

    if (!response.ok) {
      const err = await response.json();
      throw new Error(err.error);
    }

    // Download the file
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `digest-${new Date().toISOString().split('T')[0]}.epub`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } catch (err) {
    alert('Error: ' + err.message);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'EPUB';
    }
  }
}
```

**Step 2: Add Kindle send function**

```javascript
// Send queue to Kindle
async function sendQueueToKindle() {
  if (queue.length === 0) return;

  const btn = document.getElementById('queue-kindle');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Sending...';
  }

  try {
    const response = await fetch('/api/digest/kindle/curated', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slugs: queue })
    });

    if (!response.ok) {
      const err = await response.json();
      throw new Error(err.error);
    }

    alert('Sent to Kindle!');
  } catch (err) {
    alert('Error: ' + err.message);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Kindle';
    }
  }
}
```

**Step 3: Commit**

```bash
git add public/app.js
git commit -m "feat: add queue EPUB download and Kindle send functions"
```

---

## Task 10: Queue TTS Playback

**Files:**
- Create: `public/queue-player.js`

**Step 1: Create queue player module**

```javascript
// Queue TTS Player
// Chains playback of multiple articles using Web Speech API

let queuePlayerState = {
  playing: false,
  paused: false,
  currentIndex: 0,
  articles: [],
  utterance: null
};

// Start queue playback
async function startQueuePlayback() {
  const queueSlugs = JSON.parse(localStorage.getItem('sqrl-queue') || '{}').items || [];
  if (queueSlugs.length === 0) return;

  // Fetch all article content
  const articles = [];
  for (const slug of queueSlugs) {
    try {
      const res = await fetch(`/api/articles/${slug}`);
      if (res.ok) {
        articles.push(await res.json());
      }
    } catch (e) {
      console.error('Failed to fetch article:', slug, e);
    }
  }

  if (articles.length === 0) {
    alert('No articles could be loaded');
    return;
  }

  queuePlayerState.articles = articles;
  queuePlayerState.currentIndex = 0;
  queuePlayerState.playing = true;
  queuePlayerState.paused = false;

  showQueuePlayer();
  playCurrentArticle();
}

// Play current article in queue
function playCurrentArticle() {
  const { articles, currentIndex } = queuePlayerState;
  if (currentIndex >= articles.length) {
    stopQueuePlayback();
    return;
  }

  const article = articles[currentIndex];
  const settings = JSON.parse(localStorage.getItem('sqrl-queue') || '{}').settings || {};

  // Update UI
  updateNowPlaying(article.title);
  highlightQueueItem(article.slug);

  // Announce title if enabled
  if (settings.announceTitle && currentIndex > 0) {
    speakText(`Next: ${article.title}`, () => {
      speakArticleContent(article);
    });
  } else {
    speakArticleContent(article);
  }
}

// Speak article content
function speakArticleContent(article) {
  // Strip markdown formatting for cleaner speech
  const text = stripMarkdown(article.content);

  speakText(text, () => {
    const settings = JSON.parse(localStorage.getItem('sqrl-queue') || '{}').settings || {};

    if (settings.autoAdvance && queuePlayerState.playing) {
      // Brief pause then next article
      setTimeout(() => {
        queuePlayerState.currentIndex++;
        playCurrentArticle();
      }, 1500);
    } else {
      // Manual mode - wait for user
      updateNowPlaying(`Finished: ${article.title}`);
    }
  });
}

// Speak text with callback
function speakText(text, onEnd) {
  if (!('speechSynthesis' in window)) {
    alert('Text-to-speech not supported');
    return;
  }

  speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  queuePlayerState.utterance = utterance;

  // Get voice settings
  const savedVoice = localStorage.getItem('tts-voice');
  const savedRate = parseFloat(localStorage.getItem('tts-rate')) || 1.0;

  const voices = speechSynthesis.getVoices().filter(v => v.lang.startsWith('en'));
  if (savedVoice && voices[parseInt(savedVoice)]) {
    utterance.voice = voices[parseInt(savedVoice)];
  }

  utterance.rate = savedRate;
  utterance.pitch = 1.0;

  utterance.onend = () => {
    if (onEnd && queuePlayerState.playing) {
      onEnd();
    }
  };

  utterance.onerror = (e) => {
    console.error('TTS error:', e);
    stopQueuePlayback();
  };

  speechSynthesis.speak(utterance);
}

// Strip markdown for cleaner speech
function stripMarkdown(md) {
  return md
    .replace(/^#{1,6}\s+/gm, '') // Headers
    .replace(/\*\*(.+?)\*\*/g, '$1') // Bold
    .replace(/\*(.+?)\*/g, '$1') // Italic
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // Links
    .replace(/!\[[^\]]*\]\([^)]+\)/g, '') // Images
    .replace(/`{1,3}[^`]*`{1,3}/g, '') // Code
    .replace(/^>\s+/gm, '') // Blockquotes
    .replace(/^[-*+]\s+/gm, '') // Lists
    .replace(/^\d+\.\s+/gm, '') // Numbered lists
    .replace(/\n{3,}/g, '\n\n') // Multiple newlines
    .trim();
}

// Pause playback
function pauseQueuePlayback() {
  speechSynthesis.pause();
  queuePlayerState.paused = true;
  updatePlayerControls();
}

// Resume playback
function resumeQueuePlayback() {
  speechSynthesis.resume();
  queuePlayerState.paused = false;
  updatePlayerControls();
}

// Skip to next article
function skipToNextArticle() {
  speechSynthesis.cancel();
  queuePlayerState.currentIndex++;
  playCurrentArticle();
}

// Stop playback
function stopQueuePlayback() {
  speechSynthesis.cancel();
  queuePlayerState.playing = false;
  queuePlayerState.paused = false;
  queuePlayerState.currentIndex = 0;
  queuePlayerState.utterance = null;

  hideQueuePlayer();
  unhighlightAllQueueItems();
}

// UI helpers
function showQueuePlayer() {
  document.getElementById('queue-actions')?.classList.add('hidden');
  document.getElementById('queue-player')?.classList.remove('hidden');
  updatePlayerControls();
}

function hideQueuePlayer() {
  document.getElementById('queue-actions')?.classList.remove('hidden');
  document.getElementById('queue-player')?.classList.add('hidden');
}

function updateNowPlaying(text) {
  const el = document.getElementById('queue-now-playing');
  if (el) el.textContent = text;
}

function updatePlayerControls() {
  const playBtn = document.getElementById('queue-player-play');
  const pauseBtn = document.getElementById('queue-player-pause');

  if (queuePlayerState.paused) {
    playBtn?.classList.remove('hidden');
    pauseBtn?.classList.add('hidden');
  } else {
    playBtn?.classList.add('hidden');
    pauseBtn?.classList.remove('hidden');
  }
}

function highlightQueueItem(slug) {
  document.querySelectorAll('.queue-item').forEach(item => {
    item.classList.toggle('playing', item.dataset.slug === slug);
  });
}

function unhighlightAllQueueItems() {
  document.querySelectorAll('.queue-item.playing').forEach(item => {
    item.classList.remove('playing');
  });
}

// Setup player event listeners
function setupQueuePlayerListeners() {
  document.getElementById('queue-player-play')?.addEventListener('click', resumeQueuePlayback);
  document.getElementById('queue-player-pause')?.addEventListener('click', pauseQueuePlayback);
  document.getElementById('queue-player-skip')?.addEventListener('click', skipToNextArticle);
  document.getElementById('queue-player-stop')?.addEventListener('click', stopQueuePlayback);
}

// Initialize when DOM ready
document.addEventListener('DOMContentLoaded', setupQueuePlayerListeners);

// Stop playback when navigating away
window.addEventListener('beforeunload', () => {
  if (queuePlayerState.playing) {
    speechSynthesis.cancel();
  }
});
```

**Step 2: Include script in index.html**

In `public/index.html`, before the closing `</body>` tag, add:

```html
<script src="/queue-player.js"></script>
```

**Step 3: Commit**

```bash
git add public/queue-player.js public/index.html
git commit -m "feat: add queue TTS playback with article chaining"
```

---

## Task 11: Final Integration and Testing

**Files:**
- Multiple files for verification

**Step 1: Verify server starts**

```bash
cd /Users/katre/Sites/sqrl/.worktrees/queue-digest
npm run dev
```

Expected: Server starts on port 3000

**Step 2: Manual testing checklist**

- [ ] Queue button appears in header
- [ ] Clicking + on article adds to queue, shows checkmark
- [ ] Queue drawer opens/closes
- [ ] Badge shows correct count
- [ ] Drag-drop reorders queue
- [ ] Remove button removes from queue
- [ ] Clear button clears all
- [ ] EPUB downloads with selected articles
- [ ] Kindle sends selected articles
- [ ] Play starts TTS for first article
- [ ] Auto-advance plays next article
- [ ] Title announcement works between articles
- [ ] Pause/Resume works
- [ ] Skip advances to next
- [ ] Stop ends playback

**Step 3: Final commit**

```bash
git add -A
git commit -m "feat: complete queue digest feature implementation"
```

---

## Summary

| Task | Description | Files |
|------|-------------|-------|
| 1 | Queue drawer HTML | `public/index.html` |
| 2 | Queue drawer CSS | `public/styles.css` |
| 3 | Queue state management | `public/app.js` |
| 4 | Queue UI rendering | `public/app.js` |
| 5 | Article queue buttons | `public/app.js` |
| 6 | Drawer toggle/events | `public/app.js` |
| 7 | Drag-drop reorder | `public/app.js` |
| 8 | Backend endpoints | `src/routes/api.ts` |
| 9 | EPUB/Kindle functions | `public/app.js` |
| 10 | TTS playback | `public/queue-player.js` |
| 11 | Integration test | Manual verification |
