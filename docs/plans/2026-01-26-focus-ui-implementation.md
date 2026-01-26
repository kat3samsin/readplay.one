# Focus UI Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Implement manual focus mode toggle, unified sidecar zone with TOC, and refined article title styling for the reader view.

**Architecture:** CSS-driven layout with minimal JS state. Focus mode adds `.focus-mode` class to `.app` container. Sidebar hides via transform. Sidecar zone holds TOC/Up Next/Highlights with mutual exclusion.

**Tech Stack:** Vanilla JS, CSS custom properties, localStorage for persistence

---

## Task 1: Add Focus Mode State to state.js

**Files:**
- Modify: `public/state.js:54-60` (saveState function)
- Modify: `public/state.js:33-43` (initState function)

**Step 1: Add focusMode to state shape**

In `public/state.js`, add `focusMode` to the state object (around line 20-30):

```javascript
const sqrlState = {
  queue: [],
  playerState: 'idle',
  currentSlug: null,
  focusMode: false,  // ADD THIS LINE
  settings: {
    autoAdvance: true,
    announceTitle: true,
    voice: null,
    rate: 1.0
  }
};
```

**Step 2: Load focusMode in initState**

Update the `initState` function to restore focusMode from localStorage:

```javascript
function initState() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const data = JSON.parse(stored);
      sqrlState.queue = Array.isArray(data.queue) ? data.queue.slice(0, QUEUE_MAX) : [];
      sqrlState.settings = { ...sqrlState.settings, ...data.settings };
      sqrlState.focusMode = data.focusMode || false;  // ADD THIS LINE
    }
  } catch (e) {
    console.error('Failed to load state:', e);
  }
  // ... rest of function
}
```

**Step 3: Save focusMode in saveState**

Update `saveState` to persist focusMode:

```javascript
function saveState() {
  const data = {
    queue: sqrlState.queue,
    settings: sqrlState.settings,
    focusMode: sqrlState.focusMode  // ADD THIS LINE
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}
```

**Step 4: Add focusMode operations**

Add these functions before the export block (around line 320):

```javascript
// Focus mode operations
function setFocusMode(enabled) {
  sqrlState.focusMode = enabled;
  saveState();
  emitEvent('focus-mode-changed', { focusMode: enabled });
}

function getFocusMode() {
  return sqrlState.focusMode;
}

function toggleFocusMode() {
  setFocusMode(!sqrlState.focusMode);
  return sqrlState.focusMode;
}
```

**Step 5: Export the new functions**

Add to the `window.sqrlState` export object:

```javascript
window.sqrlState = {
  // ... existing exports ...

  // Focus mode
  setFocusMode,
  getFocusMode,
  toggleFocusMode,

  // Events
  on
};
```

**Step 6: Commit**

```bash
git add public/state.js
git commit -m "feat: add focus mode state management"
```

---

## Task 2: Add Focus Mode CSS

**Files:**
- Modify: `public/styles.css` (append to end)

**Step 1: Add focus mode styles**

Append these styles to the end of `public/styles.css`:

```css
/* ========================================
   Focus Mode
   ======================================== */

/* Sidebar transition for focus mode */
.app .sidebar {
  transition: transform 0.2s ease, opacity 0.2s ease;
}

/* Focus mode: hide sidebar */
.app.focus-mode .sidebar {
  transform: translateX(-100%);
  opacity: 0;
  pointer-events: none;
  position: absolute;
  left: 0;
  top: 0;
  height: 100%;
}

/* Focus mode: content takes full width, centers naturally */
.app.focus-mode .content {
  margin-left: 0;
}

/* Mobile header stays visible in focus mode */
.app.focus-mode .mobile-header {
  display: flex;
}

/* Focus toggle button in reader header */
.reader-action-btn.focus-toggle {
  position: relative;
}

.reader-action-btn.focus-toggle.active {
  color: var(--color-accent);
}

.reader-action-btn.focus-toggle.active::after {
  content: '';
  position: absolute;
  bottom: 2px;
  left: 50%;
  transform: translateX(-50%);
  width: 4px;
  height: 4px;
  background: var(--color-accent);
  border-radius: 50%;
}
```

**Step 2: Commit**

```bash
git add public/styles.css
git commit -m "feat: add focus mode CSS with sidebar transitions"
```

---

## Task 3: Add Focus Mode Toggle to Reader Header

**Files:**
- Modify: `public/views/reader.js:24-145` (getHTML method)

**Step 1: Remove back button and add TOC + Focus toggle buttons**

Replace the reader header HTML in `getHTML()` method. Find this block (lines ~27-144):

```javascript
getHTML(params) {
  return `
    <div class="reader-view">
      <header class="reader-header">
        <!-- Left: Back only -->
        <a href="/" class="back-link">
          ...
        </a>

        <!-- Center: Article title (muted context) -->
        <div id="reader-title-context" class="reader-title-context"></div>

        <!-- Right: Reading controls only -->
        <div class="reader-actions">
          <!-- Text Options -->
          ...
```

Replace with:

```javascript
getHTML(params) {
  return `
    <div class="reader-view">
      <header class="reader-header">
        <!-- Center: Article title (muted context) -->
        <div id="reader-title-context" class="reader-title-context"></div>

        <!-- Right: Reading controls -->
        <div class="reader-actions">
          <!-- Text Options -->
          <button id="text-options-toggle" class="reader-action-btn" aria-label="Text options" title="Text options">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M4 7V4h16v3"/><path d="M9 20h6"/><path d="M12 4v16"/>
            </svg>
          </button>
          <div id="text-options-menu" class="reader-popover hidden">
            <div class="popover-row">
              <label>Size</label>
              <div class="popover-controls">
                <button id="font-size-decrease" class="popover-btn" aria-label="Smaller">A-</button>
                <span id="font-size-label" class="popover-label">M</span>
                <button id="font-size-increase" class="popover-btn" aria-label="Larger">A+</button>
              </div>
            </div>
            <div class="popover-row">
              <label>Font</label>
              <div class="popover-controls" id="font-family-picker">
                <button class="font-family-option" data-font="mono">Mono</button>
                <button class="font-family-option" data-font="serif">Serif</button>
                <button class="font-family-option" data-font="sans">Sans</button>
              </div>
            </div>
            <div class="popover-row">
              <label>Width</label>
              <div class="popover-controls">
                <button id="width-decrease" class="popover-btn" aria-label="Narrower">−</button>
                <span id="width-label" class="popover-label">M</span>
                <button id="width-increase" class="popover-btn" aria-label="Wider">+</button>
              </div>
            </div>
            <div class="popover-row">
              <label>Spacing</label>
              <div class="popover-controls">
                <button id="spacing-decrease" class="popover-btn" aria-label="Tighter">−</button>
                <span id="spacing-label" class="popover-label">M</span>
                <button id="spacing-increase" class="popover-btn" aria-label="Looser">+</button>
              </div>
            </div>
          </div>

          <!-- TOC toggle -->
          <button id="toggle-toc" class="reader-action-btn" aria-label="Table of Contents" title="Table of Contents">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="15" y2="12"/><line x1="3" y1="18" x2="18" y2="18"/>
            </svg>
          </button>

          <!-- Sidecar toggle: Up Next -->
          <button id="toggle-upnext" class="reader-action-btn" aria-label="Up Next" title="Up Next">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/>
              <circle cx="4" cy="6" r="1.5" fill="currentColor"/><circle cx="4" cy="12" r="1.5" fill="currentColor"/><circle cx="4" cy="18" r="1.5" fill="currentColor"/>
            </svg>
            <span id="upnext-count" class="action-badge"></span>
          </button>

          <!-- Sidecar toggle: Highlights -->
          <button id="toggle-highlights" class="reader-action-btn" aria-label="Highlights" title="Highlights">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>
            </svg>
            <span id="highlights-count" class="action-badge"></span>
          </button>

          <!-- Overflow menu -->
          <button id="reader-overflow-btn" class="reader-action-btn" aria-label="More options" title="More options">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/>
            </svg>
          </button>
          <div id="reader-overflow-menu" class="reader-popover reader-overflow-menu hidden">
            <!-- existing overflow menu items -->
            <button id="mark-read-btn" class="overflow-item">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>
              </svg>
              <span>Mark as read</span>
            </button>
            <button id="move-folder-btn" class="overflow-item">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
              </svg>
              <span>Move to folder</span>
            </button>
            <div class="overflow-divider"></div>
            <button id="epub-btn" class="overflow-item">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
              </svg>
              <span>Download EPUB</span>
            </button>
            <button id="kindle-btn" class="overflow-item">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="8" y1="10" x2="16" y2="10"/><line x1="8" y1="14" x2="12" y2="14"/>
              </svg>
              <span>Send to Kindle</span>
            </button>
            <button id="open-original-btn" class="overflow-item">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>
              </svg>
              <span>Open original</span>
            </button>
            <div class="overflow-divider"></div>
            <button id="delete-btn" class="overflow-item overflow-danger">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
              </svg>
              <span>Delete</span>
            </button>
          </div>

          <!-- Focus mode toggle -->
          <button id="toggle-focus" class="reader-action-btn focus-toggle" aria-label="Toggle focus mode" title="Focus mode">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="3" y="3" width="18" height="18" rx="2"/><line x1="9" y1="3" x2="9" y2="21"/>
            </svg>
          </button>
        </div>
      </header>
```

**Step 2: Commit**

```bash
git add public/views/reader.js
git commit -m "feat: add TOC and focus toggle buttons to reader header"
```

---

## Task 4: Implement Focus Mode Toggle Logic

**Files:**
- Modify: `public/views/reader.js` (init and new setupFocusMode method)

**Step 1: Add setupFocusMode to init**

In the `init` method (around line 249), add a call to setupFocusMode:

```javascript
async init(params) {
  this.slug = params.get('slug');
  if (!this.slug) {
    window.Router?.navigate('/');
    return;
  }

  // Reset state
  this.article = null;
  this.highlights = [];
  this.readingProgress = { currentIndex: 0, totalElements: 0, percentage: 0 };
  this.lastSavedElementIndex = -1;
  this.finishedPromptShown = false;
  this.finishedPromptDismissed = false;

  await this.loadArticle();
  this.setupEventListeners();
  this.setupReadingOptions();
  this.setupFocusMode();  // ADD THIS LINE
  this.setupSidecar();
  this.setupHighlighter();
  this.setupFinishedPrompt();
  this.setupPlayerIntegration();
},
```

**Step 2: Add setupFocusMode method**

Add this method after `setupReadingOptions` (around line 919):

```javascript
setupFocusMode() {
  const toggleBtn = document.getElementById('toggle-focus');
  const appEl = document.querySelector('.app');

  // Apply saved focus mode state
  const focusMode = window.sqrlState?.getFocusMode() || false;
  if (focusMode) {
    appEl?.classList.add('focus-mode');
    toggleBtn?.classList.add('active');
  }

  // Toggle focus mode on button click
  toggleBtn?.addEventListener('click', () => {
    const newState = window.sqrlState?.toggleFocusMode();
    appEl?.classList.toggle('focus-mode', newState);
    toggleBtn.classList.toggle('active', newState);
  });

  // Listen for focus mode changes from other sources
  const unsub = window.sqrlState?.on('focus-mode-changed', ({ focusMode }) => {
    appEl?.classList.toggle('focus-mode', focusMode);
    toggleBtn?.classList.toggle('active', focusMode);
  });
  if (unsub) this.listeners.push(unsub);
},
```

**Step 3: Commit**

```bash
git add public/views/reader.js
git commit -m "feat: implement focus mode toggle functionality"
```

---

## Task 5: Unify Sidecar Zone (TOC + Up Next + Highlights)

**Files:**
- Modify: `public/views/reader.js` (getHTML and setupSidecar)

**Step 1: Update reader layout HTML to move TOC into sidecar**

In `getHTML`, replace the `reader-layout` section. Find:

```javascript
<div class="reader-layout">
  <aside id="toc-sidebar" class="toc-sidebar hidden">
    <div class="toc-header">Contents</div>
    <nav id="toc-nav" class="toc-nav"></nav>
  </aside>

  <article class="reader-content">
    ...
  </article>

  <!-- Right Sidecar: Up Next OR Highlights (never both) -->
  <aside id="reader-sidecar" class="reader-sidecar hidden" data-mode="highlights">
```

Replace with:

```javascript
<div class="reader-layout">
  <article class="reader-content">
    <header class="article-header">
      <h1 id="article-title"></h1>
      <div class="article-meta">
        <span id="article-author"></span>
        <span id="article-date"></span>
        <a id="article-url" href="#" target="_blank">Original</a>
        <span id="article-stats"></span>
      </div>
    </header>
    <div id="article-content" class="article-body"></div>
  </article>

  <!-- Unified Sidecar Zone: TOC, Up Next, or Highlights (one at a time) -->
  <aside id="reader-sidecar" class="reader-sidecar hidden" data-panel="none">
    <div class="sidecar-header">
      <span id="sidecar-title" class="sidecar-title">Contents</span>
      <button id="close-sidecar" class="sidecar-close" aria-label="Close">&times;</button>
    </div>

    <!-- TOC content -->
    <div id="sidecar-toc" class="sidecar-content hidden">
      <nav id="toc-nav" class="toc-nav"></nav>
    </div>

    <!-- Up Next content -->
    <div id="sidecar-upnext" class="sidecar-content hidden">
      <div id="upnext-list" class="upnext-list"></div>
    </div>

    <!-- Highlights content -->
    <div id="sidecar-highlights" class="sidecar-content hidden">
      <div id="highlights-list" class="highlights-list"></div>
    </div>
  </aside>

  <!-- Floating highlight button -->
  <button id="highlight-btn" class="highlight-btn hidden" aria-label="Highlight selection">
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>
    </svg>
  </button>

  <!-- Finished reading prompt -->
  <div id="finished-prompt" class="finished-prompt hidden">
    <div class="finished-prompt-content">
      <div class="finished-prompt-icon">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
          <polyline points="22 4 12 14.01 9 11.01"/>
        </svg>
      </div>
      <div class="finished-prompt-text">
        <strong>Finished!</strong>
        <span>Mark as read?</span>
      </div>
      <div class="finished-prompt-actions">
        <button id="finished-yes" class="finished-btn finished-btn-yes">Yes</button>
        <button id="finished-no" class="finished-btn finished-btn-no">No</button>
      </div>
    </div>
  </div>
</div>
```

**Step 2: Commit**

```bash
git add public/views/reader.js
git commit -m "feat: unify sidecar zone for TOC, Up Next, and Highlights"
```

---

## Task 6: Update Sidecar Logic for Mutual Exclusion

**Files:**
- Modify: `public/views/reader.js` (setupSidecar and related methods)

**Step 1: Replace setupSidecar method**

Replace the existing `setupSidecar` method with:

```javascript
// Active sidecar panel: null | 'toc' | 'upnext' | 'highlights'
activeSidecarPanel: null,

setupSidecar() {
  const sidecar = document.getElementById('reader-sidecar');
  const closeBtn = document.getElementById('close-sidecar');
  const toggleToc = document.getElementById('toggle-toc');
  const toggleUpNext = document.getElementById('toggle-upnext');
  const toggleHighlights = document.getElementById('toggle-highlights');

  // Toggle buttons
  toggleToc?.addEventListener('click', () => this.toggleSidecarPanel('toc'));
  toggleUpNext?.addEventListener('click', () => this.toggleSidecarPanel('upnext'));
  toggleHighlights?.addEventListener('click', () => this.toggleSidecarPanel('highlights'));

  // Close button
  closeBtn?.addEventListener('click', () => this.closeSidecar());

  // Close on Escape
  const handleEscape = (e) => {
    if (e.key === 'Escape' && this.activeSidecarPanel) {
      this.closeSidecar();
    }
  };
  document.addEventListener('keydown', handleEscape);
  this.listeners.push(() => document.removeEventListener('keydown', handleEscape));

  // Update Up Next badge
  this.updateUpNextBadge();
  const unsub = window.sqrlState?.on('queue-changed', () => {
    this.updateUpNextBadge();
    if (this.activeSidecarPanel === 'upnext') {
      this.renderUpNextList();
    }
  });
  if (unsub) this.listeners.push(unsub);
},

toggleSidecarPanel(panel) {
  if (this.activeSidecarPanel === panel) {
    this.closeSidecar();
  } else {
    this.openSidecarPanel(panel);
  }
},

openSidecarPanel(panel) {
  const sidecar = document.getElementById('reader-sidecar');
  const titleEl = document.getElementById('sidecar-title');
  const tocContent = document.getElementById('sidecar-toc');
  const upnextContent = document.getElementById('sidecar-upnext');
  const highlightsContent = document.getElementById('sidecar-highlights');

  const toggleToc = document.getElementById('toggle-toc');
  const toggleUpNext = document.getElementById('toggle-upnext');
  const toggleHighlights = document.getElementById('toggle-highlights');

  // Update active panel
  this.activeSidecarPanel = panel;
  sidecar?.setAttribute('data-panel', panel);
  sidecar?.classList.remove('hidden');

  // Update header title
  const titles = { toc: 'Contents', upnext: 'Up Next', highlights: 'Highlights' };
  if (titleEl) titleEl.textContent = titles[panel] || '';

  // Show correct content, hide others
  tocContent?.classList.toggle('hidden', panel !== 'toc');
  upnextContent?.classList.toggle('hidden', panel !== 'upnext');
  highlightsContent?.classList.toggle('hidden', panel !== 'highlights');

  // Update button active states
  toggleToc?.classList.toggle('active', panel === 'toc');
  toggleUpNext?.classList.toggle('active', panel === 'upnext');
  toggleHighlights?.classList.toggle('active', panel === 'highlights');

  // Load content if needed
  if (panel === 'upnext') {
    this.renderUpNextList();
  } else if (panel === 'toc') {
    this.renderTocInSidecar();
  }
},

closeSidecar() {
  const sidecar = document.getElementById('reader-sidecar');
  const toggleToc = document.getElementById('toggle-toc');
  const toggleUpNext = document.getElementById('toggle-upnext');
  const toggleHighlights = document.getElementById('toggle-highlights');

  this.activeSidecarPanel = null;
  sidecar?.classList.add('hidden');
  sidecar?.setAttribute('data-panel', 'none');

  // Clear all button active states
  toggleToc?.classList.remove('active');
  toggleUpNext?.classList.remove('active');
  toggleHighlights?.classList.remove('active');
},

renderTocInSidecar() {
  const nav = document.getElementById('toc-nav');
  const contentEl = document.getElementById('article-content');
  if (!nav || !contentEl) return;

  const headings = contentEl.querySelectorAll('h1, h2, h3, h4');

  if (headings.length < 2) {
    nav.innerHTML = '<div class="toc-empty">No headings found</div>';
    return;
  }

  const tocItems = [];
  headings.forEach((heading, index) => {
    const text = heading.textContent.trim();
    if (!text) return;

    let id = heading.id;
    if (!id) {
      id = text.toLowerCase().replace(/[^\w\s-]/g, '').replace(/\s+/g, '-').replace(/^-+|-+$/g, '');
      if (document.getElementById(id)) id = `${id}-${index}`;
      heading.id = id;
    }

    const level = parseInt(heading.tagName.charAt(1));
    tocItems.push({ text, id, level });
  });

  nav.innerHTML = tocItems.map(item => {
    const className = item.level >= 3 ? `toc-h${item.level}` : '';
    return `<a href="#${item.id}" class="toc-link ${className}">${item.text}</a>`;
  }).join('');
},
```

**Step 2: Remove old TOC methods**

Delete the `generateTocFromHeadings` method (it's now replaced by `renderTocInSidecar`).

**Step 3: Update renderArticle to not call old TOC method**

In `renderArticle`, remove or comment out this line:

```javascript
// this.generateTocFromHeadings();  // REMOVE - TOC now in sidecar
```

**Step 4: Commit**

```bash
git add public/views/reader.js
git commit -m "feat: implement mutual exclusion for sidecar panels"
```

---

## Task 7: Update Sidecar CSS for Unified Zone

**Files:**
- Modify: `public/styles.css`

**Step 1: Update sidecar styles**

Find the existing `.reader-view .reader-sidecar` styles (around line 4230) and update/add:

```css
/* Unified Sidecar Zone */
.reader-view .reader-sidecar {
  width: 300px;
  border-left: 1px solid var(--color-border);
  background: var(--color-bg);
  position: fixed;
  right: 0;
  top: 46px;
  height: calc(100vh - 126px);
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  z-index: 100;
  transform: translateX(0);
  transition: transform 0.2s ease;
}

.reader-view .reader-sidecar.hidden {
  transform: translateX(100%);
  pointer-events: none;
}

.reader-view .sidecar-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.75rem 1rem;
  border-bottom: 1px solid var(--color-border);
  flex-shrink: 0;
}

.reader-view .sidecar-title {
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--color-text-primary);
}

/* TOC in sidecar - subdued styling */
.reader-view .sidecar-content .toc-nav {
  display: flex;
  flex-direction: column;
}

.reader-view .sidecar-content .toc-link {
  display: block;
  padding: 0.375rem 0;
  color: var(--color-text-secondary);
  text-decoration: none;
  font-size: 0.75rem;
  line-height: 1.4;
  transition: color 0.15s;
}

.reader-view .sidecar-content .toc-link:hover {
  color: var(--color-text-primary);
}

.reader-view .sidecar-content .toc-link.toc-h3,
.reader-view .sidecar-content .toc-link.toc-h4 {
  padding-left: 0.75rem;
  font-size: 0.6875rem;
}

.reader-view .sidecar-content .toc-empty {
  padding: 1rem;
  color: var(--color-text-secondary);
  font-size: 0.8125rem;
  text-align: center;
}

/* Active toggle button states */
.reader-action-btn.active {
  color: var(--color-accent);
}
```

**Step 2: Remove old TOC sidebar styles**

Delete or comment out the old `.reader-view .toc-sidebar` styles (around lines 4184-4227).

**Step 3: Commit**

```bash
git add public/styles.css
git commit -m "feat: update sidecar CSS for unified panel zone"
```

---

## Task 8: Refine Article Title Styling

**Files:**
- Modify: `public/styles.css`

**Step 1: Update article header styles**

Find `.reader-view .article-header h1` (around line 4158) and update:

```css
.reader-view .article-header h1 {
  font-size: 1.5rem;  /* Reduced from 1.75rem (~14% smaller) */
  font-weight: 700;
  color: var(--color-text-primary);
  line-height: 1.25;  /* Tighter line-height */
  margin-bottom: 0.5rem;  /* Reduced from 0.75rem */
  max-width: 90%;  /* Narrower than body text */
}

.reader-view .article-header {
  margin-bottom: 1.5rem;  /* Reduced from 2rem */
  padding-bottom: 0.75rem;  /* Reduced from 1rem */
  border-bottom: 1px solid var(--color-border);
}
```

**Step 2: Commit**

```bash
git add public/styles.css
git commit -m "feat: refine article title styling for faster content entry"
```

---

## Task 9: Clean Up and Test

**Files:**
- Modify: `public/views/reader.js` (cleanup unused code)

**Step 1: Remove unused methods and properties**

In `reader.js`, remove:
- `sidecarMode` property (line ~1132)
- `setSidecarMode` method (if still present after Task 6)
- Any remaining references to old sidecar tabs

**Step 2: Verify cleanup call resets focus mode class**

In the `cleanup` method, ensure focus mode class is removed when leaving reader:

```javascript
cleanup() {
  // Save progress before leaving
  this.stopProgressSaveInterval();

  // Remove focus mode class (but keep state for next reader view)
  // document.querySelector('.app')?.classList.remove('focus-mode');  // Optional: uncomment if focus should only apply in reader

  // Detach player DOM
  window.globalPlayer?.detachDOM();

  // ... rest of cleanup
}
```

**Step 3: Test manually**

Run the dev server and verify:
1. Focus mode toggle works (sidebar hides/shows)
2. Focus mode persists across page reloads
3. TOC button opens sidecar with TOC content
4. Up Next button opens sidecar with queue
5. Highlights button opens sidecar with highlights
6. Opening one panel closes others
7. Escape key closes sidecar
8. Article title is smaller and less poster-like

```bash
pnpm dev
```

**Step 4: Commit final cleanup**

```bash
git add public/views/reader.js public/styles.css
git commit -m "chore: clean up unused sidecar code"
```

---

## Summary

Total tasks: 9

Files modified:
- `public/state.js` - Focus mode state management
- `public/styles.css` - Focus mode CSS, sidecar styles, title refinement
- `public/views/reader.js` - Header buttons, focus toggle, unified sidecar

Key behaviors:
- Focus mode toggle in reader header (persists in localStorage)
- Sidebar slides out with CSS transform in focus mode
- Unified sidecar zone (right side, ~300px)
- TOC, Up Next, Highlights share sidecar (mutual exclusion)
- TOC styled as quiet scaffolding
- Article title tighter, less poster-like
