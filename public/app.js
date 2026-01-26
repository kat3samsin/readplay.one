// State
let articles = [];
let folders = [];
let currentFolder = null;
let currentFilter = 'all';
let searchQuery = '';
let selectedArticles = new Set();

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
    list.innerHTML = '<div class="queue-empty">No articles yet. Click the headphones icon on articles to add them.</div>';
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
        <button class="queue-item-remove" data-slug="${article.slug}" aria-label="Remove from Up Next">&times;</button>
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
  document.getElementById('queue-pause')?.toggleAttribute('disabled', !hasItems);
  document.getElementById('queue-back')?.toggleAttribute('disabled', !hasItems);
  document.getElementById('queue-forward')?.toggleAttribute('disabled', !hasItems);
  document.getElementById('queue-more-btn')?.toggleAttribute('disabled', !hasItems);
}

// Update add-to-queue buttons on article cards
function updateArticleQueueButtons() {
  document.querySelectorAll('.add-to-queue-btn').forEach(btn => {
    const slug = btn.dataset.slug;
    const inQueue = queue.includes(slug);
    btn.classList.toggle('in-queue', inQueue);
    btn.title = inQueue ? 'Remove from Up Next' : 'Add to Up Next';
  });
}

// Toggle queue drawer visibility
function toggleQueueDrawer() {
  const drawer = document.getElementById('queue-drawer');
  drawer?.classList.toggle('hidden');
}

// Close queue drawer
function closeQueueDrawer() {
  document.getElementById('queue-drawer')?.classList.add('hidden');
}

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

// Keep lowercase for branding
function capitalize(str) {
  return str;
}

// Display names for folders (storage names unchanged for Obsidian compatibility)
function getFolderDisplayName(folder) {
  const displayNames = {
    'inbox': 'Inbox',
    'read': 'Read',
    'archived': 'Archived'
  };
  return displayNames[folder] || folder.charAt(0).toUpperCase() + folder.slice(1);
}

// DOM elements
const articleList = document.getElementById('article-list');
const folderList = document.getElementById('folder-list');
const urlInput = document.getElementById('url-input');
const saveBtn = document.getElementById('save-btn');
const searchInput = document.getElementById('search-input');
const filterBtns = document.querySelectorAll('.filter-btn');
const bookmarkletLink = document.getElementById('bookmarklet-link');
const modal = document.getElementById('modal');
const modalTitle = document.getElementById('modal-title');
const modalBody = document.getElementById('modal-body');
const modalCancel = document.getElementById('modal-cancel');
const modalConfirm = document.getElementById('modal-confirm');

// Initialize
async function init() {
  await Promise.all([loadFolders(), loadArticles(), loadBookmarklet()]);
  render();
  setupEventListeners();

  loadQueue();
  updateQueueUI();

  // Restore settings checkboxes
  const autoAdvanceEl = document.getElementById('queue-auto-advance');
  const announceTitleEl = document.getElementById('queue-announce-title');
  if (autoAdvanceEl) autoAdvanceEl.checked = queueSettings.autoAdvance;
  if (announceTitleEl) announceTitleEl.checked = queueSettings.announceTitle;
}

// API calls
async function loadArticles() {
  const res = await fetch('/api/articles');
  articles = await res.json();
}

async function loadFolders() {
  const res = await fetch('/api/folders');
  folders = await res.json();
}

async function loadBookmarklet() {
  if (!bookmarkletLink) return;
  const res = await fetch('/api/bookmarklet');
  const data = await res.json();
  bookmarkletLink.href = data.bookmarklet;
}

async function saveArticle(url, force = false) {
  const res = await fetch('/api/articles', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, force })
  });

  if (res.status === 409) {
    // Duplicate article
    const data = await res.json();
    return { duplicate: true, existing: data.existing };
  }

  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error);
  }

  return res.json();
}

async function deleteArticle(slug) {
  await fetch(`/api/articles/${slug}`, { method: 'DELETE' });
}

async function moveArticle(slug, folder) {
  await fetch(`/api/articles/${slug}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ folder })
  });
}

// Rendering
function render() {
  renderFolders();
  renderArticles();
}

function renderFolders() {
  // Count articles per folder
  const counts = {};
  articles.forEach(a => {
    counts[a.folder] = (counts[a.folder] || 0) + 1;
  });

  const allCount = articles.length;

  folderList.innerHTML = `
    <li class="${!currentFolder ? 'active' : ''}" data-folder="">
      <span>All</span>
      <span class="count">${allCount}</span>
    </li>
    ${folders.map(f => `
      <li class="${currentFolder === f ? 'active' : ''}" data-folder="${f}">
        <span>${getFolderDisplayName(f)}</span>
        <span class="count">${counts[f] || 0}</span>
      </li>
    `).join('')}
  `;

  // Add click handlers
  folderList.querySelectorAll('li').forEach(li => {
    li.addEventListener('click', () => {
      currentFolder = li.dataset.folder || null;
      render();
      // Close sidebar on mobile
      if (window.closeMobileSidebar) {
        window.closeMobileSidebar();
      }
    });
  });
}

function renderArticles() {
  let filtered = articles;

  // Filter by folder
  if (currentFolder) {
    filtered = filtered.filter(a => a.folder === currentFolder);
  }

  // Filter by read status
  if (currentFilter === 'unread') {
    filtered = filtered.filter(a => !a.read);
  }

  // Filter by search
  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    filtered = filtered.filter(a =>
      a.title.toLowerCase().includes(q) ||
      (a.author && a.author.toLowerCase().includes(q))
    );
  }

  if (filtered.length === 0) {
    articleList.innerHTML = `
      <div class="empty-state">
        <h3>No articles</h3>
        <p>Save an article using the URL box or bookmarklet.</p>
      </div>
    `;
    return;
  }

  articleList.innerHTML = filtered.map(a => {
    const domain = new URL(a.url).hostname.replace('www.', '');
    const readTime = Math.ceil(a.word_count / 200);

    // Use P2 favicon for WordPress.com P2 posts
    const isP2 = domain.endsWith('.wordpress.com') || domain === 'wordpress.com' || domain.includes('p2');
    const faviconUrl = isP2
      ? 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAzMiAzMiI+PHJlY3Qgd2lkdGg9IjMyIiBoZWlnaHQ9IjMyIiBmaWxsPSIjMDAwIi8+PHRleHQgeD0iMTYiIHk9IjIyIiBmb250LWZhbWlseT0ic3lzdGVtLXVpLHNhbnMtc2VyaWYiIGZvbnQtc2l6ZT0iMTYiIGZvbnQtd2VpZ2h0PSJib2xkIiBmaWxsPSIjZmZmIiB0ZXh0LWFuY2hvcj0ibWlkZGxlIj5QMjwvdGV4dD48L3N2Zz4='
      : `https://www.google.com/s2/favicons?domain=${domain}&sz=32`;

    const isSelected = selectedArticles.has(a.slug);

    // Determine progress state
    const progress = a.progress?.percent || 0;
    const hasProgress = progress > 0 && !a.read;
    const isFinished = progress >= 100 && !a.read;

    // Progress label text
    let progressLabel = '';
    if (!a.read && progress > 0) {
      progressLabel = isFinished ? 'Finished' : `${progress}% read`;
    }

    return `
      <div class="article-card ${a.read ? 'read' : ''} ${isSelected ? 'selected' : ''} ${hasProgress ? 'has-progress' : ''} ${isFinished ? 'finished' : ''}" data-slug="${a.slug}">
        <input type="checkbox" class="article-checkbox" data-slug="${a.slug}" ${isSelected ? 'checked' : ''}>
        <img class="article-favicon" src="${faviconUrl}" alt="" width="16" height="16" onerror="this.style.display='none'">
        <a href="/reader.html?slug=${a.slug}" class="article-info-link">
        <div class="article-info">
          <h3>${escapeHtml(a.title)}</h3>
          <div class="article-meta">
            <span>${domain}</span>
            ${a.author ? `<span>${escapeHtml(a.author)}</span>` : ''}
            ${a.published ? `<span>${new Date(a.published).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}</span>` : ''}
            <span>${readTime} min read</span>
            ${progressLabel ? `<span class="progress-label ${isFinished ? 'finished' : ''}">${progressLabel}</span>` : ''}
            <span>${getFolderDisplayName(a.folder)}</span>
          </div>
        </div>
        </a>
        <div class="article-actions">
          <button class="add-to-queue-btn icon-btn" data-slug="${a.slug}" title="Add to Up Next">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M3 18v-6a9 9 0 0 1 18 0v6"></path>
              <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"></path>
            </svg>
          </button>
          <button class="icon-btn archive-btn" data-slug="${a.slug}" data-folder="${a.folder}" title="Archive">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="21 8 21 21 3 21 3 8"/>
              <rect x="1" y="3" width="22" height="5"/>
              <line x1="10" y1="12" x2="14" y2="12"/>
            </svg>
          </button>
          <button class="icon-btn delete-btn" data-slug="${a.slug}" title="Delete">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="3 6 5 6 21 6"/>
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
              <line x1="10" y1="11" x2="10" y2="17"/>
              <line x1="14" y1="11" x2="14" y2="17"/>
            </svg>
          </button>
        </div>
        ${hasProgress ? `<div class="article-progress-bar"><div class="article-progress-fill" style="width: ${progress}%"></div></div>` : ''}
      </div>
    `;
  }).join('');

  // Add checkbox handlers
  articleList.querySelectorAll('.article-checkbox').forEach(checkbox => {
    checkbox.addEventListener('change', (e) => {
      e.stopPropagation();
      const slug = checkbox.dataset.slug;
      const card = checkbox.closest('.article-card');
      if (checkbox.checked) {
        selectedArticles.add(slug);
        card?.classList.add('selected');
      } else {
        selectedArticles.delete(slug);
        card?.classList.remove('selected');
      }
      updateBulkActions();
    });

    checkbox.addEventListener('click', (e) => {
      e.stopPropagation();
    });
  });

  // Add archive handlers
  articleList.querySelectorAll('.archive-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const slug = btn.dataset.slug;
      const currentFolder = btn.dataset.folder;
      // Toggle between inbox and archived
      const newFolder = currentFolder === 'archived' ? 'inbox' : 'archived';
      await moveArticle(slug, newFolder);
      await loadArticles();
      render();
    });
  });

  // Add delete handlers
  articleList.querySelectorAll('.delete-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const slug = btn.dataset.slug;
      if (confirm('Delete this article?')) {
        await deleteArticle(slug);
        await loadArticles();
        render();
      }
    });
  });

  // Add queue button handlers
  articleList.querySelectorAll('.add-to-queue-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleQueue(btn.dataset.slug);
    });
  });

  updateArticleQueueButtons();
}

// Bulk actions
function updateBulkActions() {
  const bulkActions = document.getElementById('bulk-actions');
  const bulkCount = document.getElementById('bulk-count');

  if (selectedArticles.size > 0) {
    bulkActions?.classList.remove('hidden');
    if (bulkCount) {
      bulkCount.textContent = `${selectedArticles.size} selected`;
    }
  } else {
    bulkActions?.classList.add('hidden');
  }
}

function clearSelection() {
  selectedArticles.clear();
  updateBulkActions();
  render();
}

async function bulkAction(action) {
  if (selectedArticles.size === 0) return;

  const slugs = Array.from(selectedArticles);

  try {
    await fetch('/api/articles/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slugs, action })
    });

    selectedArticles.clear();
    await loadArticles();
    render();
    updateBulkActions();
  } catch (err) {
    alert('Error: ' + err.message);
  }
}

// Event listeners
function setupEventListeners() {
  // Save URL
  saveBtn.addEventListener('click', async () => {
    const url = urlInput.value.trim();
    if (!url) return;

    saveBtn.disabled = true;
    saveBtn.classList.add('loading');

    try {
      const result = await saveArticle(url);

      if (result.duplicate) {
        // Show duplicate dialog
        const existing = result.existing;
        const savedDate = new Date(existing.saved).toLocaleDateString();
        const action = confirm(
          `This article was already saved on ${savedDate}.\n\n` +
          `"${existing.title}"\n\n` +
          `Click OK to view the existing article, or Cancel to save a new copy.`
        );

        if (action) {
          // Go to existing article
          window.location.href = `/reader.html?slug=${existing.slug}`;
          return;
        } else {
          // Force save a new copy
          await saveArticle(url, true);
        }
      }

      urlInput.value = '';
      await loadArticles();
      render();
    } catch (err) {
      alert('Error: ' + err.message);
    } finally {
      saveBtn.disabled = false;
      saveBtn.classList.remove('loading');
    }
  });

  urlInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') saveBtn.click();
  });

  // Filter buttons
  filterBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      filterBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentFilter = btn.dataset.filter;
      render();
    });
  });

  // Search
  searchInput.addEventListener('input', (e) => {
    searchQuery = e.target.value;
    render();
  });

  // Modal
  modalCancel.addEventListener('click', hideModal);

  // Bulk actions
  document.getElementById('bulk-archive')?.addEventListener('click', () => {
    if (confirm(`Archive ${selectedArticles.size} article(s)?`)) {
      bulkAction('archive');
    }
  });

  document.getElementById('bulk-delete')?.addEventListener('click', () => {
    if (confirm(`Delete ${selectedArticles.size} article(s)?`)) {
      bulkAction('delete');
    }
  });

  document.getElementById('bulk-cancel')?.addEventListener('click', clearSelection);

  document.getElementById('bulk-select-all')?.addEventListener('click', () => {
    // Select all currently visible articles
    articleList.querySelectorAll('.article-checkbox').forEach(checkbox => {
      const slug = checkbox.dataset.slug;
      selectedArticles.add(slug);
      checkbox.checked = true;
      checkbox.closest('.article-card')?.classList.add('selected');
    });
    updateBulkActions();
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      hideModal();
      closeQueueDrawer();
    }
  });

  // Theme picker
  setupThemePicker();

  // Mobile sidebar
  setupMobileSidebar();

  // Queue drawer toggle
  document.getElementById('queue-toggle')?.addEventListener('click', toggleQueueDrawer);
  document.getElementById('queue-close')?.addEventListener('click', closeQueueDrawer);

  // Queue playback controls
  document.getElementById('queue-play')?.addEventListener('click', () => {
    // Resume if paused, otherwise start fresh
    if (queuePlayerState.paused) {
      resumeQueuePlayback();
    } else {
      startQueuePlayback();
    }
  });
  document.getElementById('queue-pause')?.addEventListener('click', pauseQueuePlayback);
  document.getElementById('queue-back')?.addEventListener('click', goToPreviousArticle);
  document.getElementById('queue-forward')?.addEventListener('click', goToNextArticle);

  // Queue more menu toggle
  const moreBtn = document.getElementById('queue-more-btn');
  const moreMenu = document.getElementById('queue-more-menu');
  moreBtn?.addEventListener('click', () => {
    moreMenu?.classList.toggle('hidden');
  });

  // Close more menu when clicking outside
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.queue-more')) {
      moreMenu?.classList.add('hidden');
    }
  });

  // Queue menu actions
  document.getElementById('queue-clear')?.addEventListener('click', () => {
    moreMenu?.classList.add('hidden');
    if (confirm('Clear all items from Up Next?')) {
      clearQueue();
    }
  });

  document.getElementById('queue-epub')?.addEventListener('click', () => {
    moreMenu?.classList.add('hidden');
    downloadQueueEpub();
  });

  document.getElementById('queue-kindle')?.addEventListener('click', () => {
    moreMenu?.classList.add('hidden');
    sendQueueToKindle();
  });

  // Queue settings
  document.getElementById('queue-auto-advance')?.addEventListener('change', (e) => {
    queueSettings.autoAdvance = e.target.checked;
    saveQueue();
  });

  document.getElementById('queue-announce-title')?.addEventListener('change', (e) => {
    queueSettings.announceTitle = e.target.checked;
    saveQueue();
  });

  // Queue voice and speed settings
  setupQueueVoiceSettings();
}

// Setup voice selection and speed controls for queue TTS
function setupQueueVoiceSettings() {
  const voiceSelect = document.getElementById('queue-voice-select');
  const speedSlider = document.getElementById('queue-speed-slider');
  const speedValue = document.getElementById('queue-speed-value');

  if (!voiceSelect || !speedSlider) return;

  // Preferred voices (same as reader)
  const PREFERRED_VOICES = [
    'Premium', 'Enhanced', 'Ava', 'Zoe', 'Allison', 'Susan',
    'Samantha', 'Daniel', 'Karen', 'Moira', 'Fiona', 'Tessa',
    'Google US English', 'Google UK English'
  ];

  // Populate voices
  function populateVoices() {
    const voices = speechSynthesis.getVoices();
    const englishVoices = voices.filter(v => v.lang.startsWith('en'));

    // Filter to preferred voices, keeping original index
    const preferredVoices = englishVoices
      .map((v, idx) => ({ voice: v, index: idx }))
      .filter(({ voice }) => PREFERRED_VOICES.some(pref => voice.name.includes(pref)));

    // Fallback to all English if no preferred found
    const voicesToShow = preferredVoices.length > 0 ? preferredVoices :
      englishVoices.map((v, idx) => ({ voice: v, index: idx }));

    voiceSelect.innerHTML = '';
    voicesToShow.forEach(({ voice, index }) => {
      const option = document.createElement('option');
      option.value = index;
      option.textContent = voice.name
        .replace('Microsoft ', '')
        .replace(' Online (Natural)', '');
      voiceSelect.appendChild(option);
    });

    // Restore saved voice
    const savedVoice = localStorage.getItem('tts-voice');
    if (savedVoice && voiceSelect.querySelector(`option[value="${savedVoice}"]`)) {
      voiceSelect.value = savedVoice;
    } else if (voicesToShow.length > 0) {
      voiceSelect.value = voicesToShow[0].index;
    }
  }

  // Handle voices loaded asynchronously
  if (speechSynthesis.getVoices().length > 0) {
    populateVoices();
  }
  speechSynthesis.onvoiceschanged = populateVoices;

  // Voice selection change
  voiceSelect.addEventListener('change', (e) => {
    localStorage.setItem('tts-voice', e.target.value);
    // Restart if currently playing to apply new voice
    if (typeof restartCurrentArticle === 'function') {
      restartCurrentArticle();
    }
  });

  // Speed control
  const savedRate = parseFloat(localStorage.getItem('tts-rate')) || 1.0;
  speedSlider.value = savedRate;
  speedValue.textContent = savedRate.toFixed(1);

  function updateSpeed(rate) {
    rate = Math.max(0.5, Math.min(2, Math.round(rate * 10) / 10));
    speedSlider.value = rate;
    speedValue.textContent = rate.toFixed(1);
    localStorage.setItem('tts-rate', rate.toString());
    // Restart if currently playing to apply new speed
    if (typeof restartCurrentArticle === 'function') {
      restartCurrentArticle();
    }
  }

  speedSlider.addEventListener('input', (e) => {
    updateSpeed(parseFloat(e.target.value));
  });

  document.getElementById('queue-speed-down')?.addEventListener('click', () => {
    updateSpeed(parseFloat(speedSlider.value) - 0.1);
  });

  document.getElementById('queue-speed-up')?.addEventListener('click', () => {
    updateSpeed(parseFloat(speedSlider.value) + 0.1);
  });
}

// Theme picker
function setupThemePicker() {
  const toggle = document.getElementById('theme-toggle');
  const menu = document.getElementById('theme-menu');
  const buttons = menu?.querySelectorAll('button');

  function getCurrentTheme() {
    return document.documentElement.getAttribute('data-theme') || 'default';
  }

  function setTheme(theme) {
    if (theme === 'default') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', theme);
    }
    localStorage.setItem('theme', theme);
    updateActiveButton();
  }

  function updateActiveButton() {
    const current = getCurrentTheme();
    buttons?.forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-theme') === current);
    });
  }

  function closeMenu() {
    menu?.classList.add('hidden');
  }

  toggle?.addEventListener('click', (e) => {
    e.stopPropagation();
    menu?.classList.toggle('hidden');
  });

  buttons?.forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const theme = btn.getAttribute('data-theme');
      if (theme) setTheme(theme);
      closeMenu();
    });
  });

  document.addEventListener('click', closeMenu);

  updateActiveButton();
}

// Modal helpers
let modalCallback = null;

function showModal(title, bodyHtml, onConfirm) {
  modalTitle.textContent = title;
  modalBody.innerHTML = bodyHtml;
  modalCallback = onConfirm;
  modal.classList.remove('hidden');

  const input = modalBody.querySelector('input');
  if (input) input.focus();

  modalConfirm.onclick = async () => {
    if (modalCallback) await modalCallback();
    hideModal();
  };
}

function hideModal() {
  modal.classList.add('hidden');
  modalCallback = null;
}

// Mobile sidebar
function setupMobileSidebar() {
  const menuToggle = document.getElementById('menu-toggle');
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');

  if (!menuToggle || !sidebar) return;

  function openSidebar() {
    sidebar.classList.add('open');
    backdrop?.classList.add('visible');
    document.body.style.overflow = 'hidden';
  }

  function closeSidebar() {
    sidebar.classList.remove('open');
    backdrop?.classList.remove('visible');
    document.body.style.overflow = '';
  }

  menuToggle.addEventListener('click', () => {
    if (sidebar.classList.contains('open')) {
      closeSidebar();
    } else {
      openSidebar();
    }
  });

  backdrop?.addEventListener('click', closeSidebar);

  // Close sidebar when pressing Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && sidebar.classList.contains('open')) {
      closeSidebar();
    }
  });

  // Expose closeSidebar globally for folder clicks
  window.closeMobileSidebar = closeSidebar;
}

// Utilities
function escapeHtml(str) {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Start
init();
