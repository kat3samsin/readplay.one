// readplay Focus UI - Now / Up Next Dashboard
// State is managed by state.js (window.readplayState)
// Player is managed by global-player.js (window.globalPlayer)

let articles = [];
let articlesMap = new Map(); // slug -> article for quick lookup

// DOM elements
const urlInput = document.getElementById('url-input');
const saveBtn = document.getElementById('save-btn');
const nowCard = document.getElementById('now-card');
const upNextList = document.getElementById('up-next-list');
const upNextCount = document.getElementById('up-next-count');
const queueTotalTime = document.getElementById('queue-total-time');
const upNextFull = document.getElementById('up-next-full');
const modal = document.getElementById('modal');
const modalTitle = document.getElementById('modal-title');
const modalBody = document.getElementById('modal-body');
const modalCancel = document.getElementById('modal-cancel');
const modalConfirm = document.getElementById('modal-confirm');

// Initialize
async function init() {
  await loadArticles();
  render();
  setupEventListeners();
  setupPlayerListeners();
  checkStaleItems();
}

// API calls
async function loadArticles() {
  const res = await fetch('/api/articles');
  articles = await res.json();
  articlesMap.clear();
  articles.forEach(a => articlesMap.set(a.slug, a));
}

async function saveArticleUrl(url, force = false) {
  const res = await fetch('/api/articles', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, force })
  });

  if (res.status === 409) {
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

async function archiveArticle(slug) {
  await fetch(`/api/articles/${slug}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ folder: 'archived', read: true })
  });
}

// Rendering
function render() {
  renderNowCard();
  renderUpNextList();
  updateNavCount();
}

function renderNowCard() {
  const queue = window.readplayState?.getQueue() || [];
  const nowSlug = queue[0];

  if (!nowSlug) {
    nowCard.classList.add('empty');
    nowCard.innerHTML = `
      <div class="now-empty">
        <p>Nothing playing</p>
        <span>Add articles to your queue, then tap play</span>
      </div>
    `;
    return;
  }

  const article = articlesMap.get(nowSlug);
  if (!article) {
    nowCard.classList.add('empty');
    nowCard.innerHTML = `
      <div class="now-empty">
        <p>Article not found</p>
        <span>The queued article may have been deleted</span>
      </div>
    `;
    return;
  }

  nowCard.classList.remove('empty');

  const domain = new URL(article.url).hostname.replace('www.', '');
  const readTime = Math.ceil(article.word_count / 200);
  const progress = article.progress?.percent || 0;
  const timeRemaining = progress > 0
    ? Math.ceil(readTime * (1 - progress / 100))
    : readTime;

  const faviconUrl = getFaviconUrl(domain);
  const playerStatus = window.globalPlayer?.getPlayerStatus() || {};
  const isPlaying = playerStatus.state === 'playing' && playerStatus.slug === nowSlug;
  const isPaused = playerStatus.state === 'paused' && playerStatus.slug === nowSlug;

  nowCard.innerHTML = `
    <div class="now-card-content">
      <div class="now-card-info">
        <img class="now-card-favicon" src="${faviconUrl}" alt="" width="24" height="24" onerror="this.style.display='none'">
        <div class="now-card-text">
          <h3 class="now-card-title">${escapeHtml(article.title)}</h3>
          <div class="now-card-meta">
            <span>${domain}</span>
            ${article.author ? `<span>${escapeHtml(article.author)}</span>` : ''}
            <span>${timeRemaining} min ${progress > 0 ? 'left' : ''}</span>
          </div>
        </div>
      </div>
      ${progress > 0 ? `
        <div class="now-card-progress">
          <div class="now-card-progress-fill" style="width: ${progress}%"></div>
        </div>
      ` : ''}
      <div class="now-card-actions">
        <a href="/reader.html?slug=${nowSlug}" class="now-card-btn primary">
          ${progress > 0 ? 'Continue Reading' : 'Start Reading'}
        </a>
        <button class="now-card-btn ${isPlaying ? 'active' : ''}" id="now-listen-btn">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            ${isPlaying ? '<rect x="6" y="4" width="4" height="16" fill="currentColor"/><rect x="14" y="4" width="4" height="16" fill="currentColor"/>' : '<polygon points="5 3 19 12 5 21" fill="currentColor"/>'}
          </svg>
          ${isPlaying ? 'Pause' : (isPaused ? 'Resume' : 'Play')}
        </button>
        <div class="now-card-overflow">
          <button class="now-card-overflow-btn" id="now-overflow-btn">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>
          </button>
          <div id="now-overflow-menu" class="now-overflow-menu hidden">
            <button data-action="archive">Archive</button>
            <button data-action="delete" class="danger">Delete</button>
          </div>
        </div>
      </div>
    </div>
  `;

  // Listen button handler
  document.getElementById('now-listen-btn')?.addEventListener('click', () => {
    if (isPlaying) {
      window.globalPlayer?.pausePlayback();
    } else if (isPaused) {
      window.globalPlayer?.resumePlayback();
    } else {
      window.globalPlayer?.playQueue();
    }
  });

  // Overflow menu
  const overflowBtn = document.getElementById('now-overflow-btn');
  const overflowMenu = document.getElementById('now-overflow-menu');

  overflowBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    overflowMenu?.classList.toggle('hidden');
  });

  overflowMenu?.querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', async () => {
      const action = btn.dataset.action;
      if (action === 'archive') {
        window.readplayState?.removeFromQueue(nowSlug);
        await archiveArticle(nowSlug);
        await loadArticles();
        render();
      } else if (action === 'delete') {
        if (confirm('Delete this article?')) {
          window.readplayState?.removeFromQueue(nowSlug);
          await deleteArticle(nowSlug);
          await loadArticles();
          render();
        }
      }
      overflowMenu?.classList.add('hidden');
    });
  });

  // Close menu on click outside
  document.addEventListener('click', () => overflowMenu?.classList.add('hidden'));
}

function renderUpNextList() {
  const queue = window.readplayState?.getQueue() || [];
  const upNext = queue.slice(1); // Skip the "Now" item
  const QUEUE_MAX = window.readplayState?.QUEUE_MAX || 7;

  // Update full notice
  if (upNextFull) {
    upNextFull.classList.toggle('hidden', queue.length < QUEUE_MAX);
  }

  if (upNext.length === 0 && queue.length === 0) {
    upNextList.innerHTML = `
      <div class="up-next-empty">
        <p>Queue empty</p>
        <a href="/later.html">Browse Library</a> to add articles
      </div>
    `;
    updateQueueTotalTime([]);
    return;
  }

  if (upNext.length === 0 && queue.length === 1) {
    upNextList.innerHTML = `
      <div class="up-next-empty">
        <p>No more articles queued</p>
        <a href="/later.html">Add more from Library</a>
      </div>
    `;
    updateQueueTotalTime([]);
    return;
  }

  const upNextArticles = upNext.map(slug => articlesMap.get(slug)).filter(Boolean);

  upNextList.innerHTML = upNextArticles.map((article, index) => {
    const domain = new URL(article.url).hostname.replace('www.', '');
    const readTime = Math.ceil(article.word_count / 200);
    const faviconUrl = getFaviconUrl(domain);

    return `
      <div class="up-next-item" data-slug="${article.slug}" data-index="${index + 1}" draggable="true">
        <span class="up-next-drag">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="2"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="9" cy="18" r="2"/><circle cx="15" cy="18" r="2"/></svg>
        </span>
        <img class="up-next-favicon" src="${faviconUrl}" alt="" width="16" height="16" onerror="this.style.display='none'">
        <div class="up-next-info">
          <a href="/reader.html?slug=${article.slug}" class="up-next-title">${escapeHtml(article.title)}</a>
          <div class="up-next-meta">${domain} · ${readTime} min</div>
        </div>
        <button class="up-next-remove" data-slug="${article.slug}" aria-label="Remove">&times;</button>
      </div>
    `;
  }).join('');

  // Remove button handlers
  upNextList.querySelectorAll('.up-next-remove').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      window.readplayState?.removeFromQueue(btn.dataset.slug);
      render();
    });
  });

  // Drag and drop
  setupUpNextDragDrop();

  // Update total time
  updateQueueTotalTime(upNextArticles);
}

function updateQueueTotalTime(upNextArticles) {
  if (!queueTotalTime) return;

  const nowSlug = window.readplayState?.getNowPlaying();
  const nowArticle = nowSlug ? articlesMap.get(nowSlug) : null;

  let totalMinutes = 0;
  if (nowArticle) {
    totalMinutes += Math.ceil(nowArticle.word_count / 200);
  }
  upNextArticles.forEach(a => {
    totalMinutes += Math.ceil(a.word_count / 200);
  });

  if (totalMinutes > 0) {
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    queueTotalTime.textContent = hours > 0
      ? `${hours}h ${minutes}m total`
      : `${minutes}m total`;
  } else {
    queueTotalTime.textContent = '';
  }
}

function updateNavCount() {
  const queue = window.readplayState?.getQueue() || [];
  if (upNextCount) {
    upNextCount.textContent = queue.length.toString();
    upNextCount.classList.toggle('hidden', queue.length === 0);
  }
}

function setupUpNextDragDrop() {
  let draggedItem = null;
  let draggedIndex = -1;

  upNextList.querySelectorAll('.up-next-item').forEach(item => {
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
        window.readplayState?.reorderQueue(draggedIndex, targetIndex);
        render();
      }
    });
  });
}

// Event listeners
function setupEventListeners() {
  // Save URL
  saveBtn?.addEventListener('click', handleSaveUrl);
  urlInput?.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') handleSaveUrl();
  });

  // Queue state changes
  window.readplayState?.on('queue-changed', () => {
    render();
  });

  // Theme picker
  setupThemePicker();

  // Sidebar navigation
  setupSidebarNav();

  // Mobile sidebar
  setupMobileSidebar();

  // Queue menu
  setupQueueMenu();

  // Player bar controls
  setupPlayerBar();

  // Stale dismiss
  document.getElementById('stale-dismiss')?.addEventListener('click', () => {
    localStorage.setItem('stale-dismissed', new Date().toISOString().split('T')[0]);
    document.getElementById('stale-prompt')?.classList.add('hidden');
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      hideModal();
    }
  });
}

async function handleSaveUrl() {
  const url = urlInput?.value.trim();
  if (!url) return;

  saveBtn.disabled = true;
  saveBtn.classList.add('loading');

  try {
    const result = await saveArticleUrl(url);

    if (result.duplicate) {
      const existing = result.existing;
      const savedDate = new Date(existing.saved).toLocaleDateString();
      const action = confirm(
        `This article was already saved on ${savedDate}.\n\n` +
        `"${existing.title}"\n\n` +
        `Click OK to view it, or Cancel to save a new copy.`
      );

      if (action) {
        window.location.href = `/reader.html?slug=${existing.slug}`;
        return;
      } else {
        await saveArticleUrl(url, true);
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
}

function setupQueueMenu() {
  const moreBtn = document.getElementById('queue-more-btn');
  const moreMenu = document.getElementById('queue-more-menu');

  moreBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    moreMenu?.classList.toggle('hidden');
  });

  document.addEventListener('click', () => moreMenu?.classList.add('hidden'));

  document.getElementById('queue-clear')?.addEventListener('click', () => {
    moreMenu?.classList.add('hidden');
    if (confirm('Clear all items from Up Next?')) {
      window.readplayState?.clearQueue();
      render();
    }
  });

  document.getElementById('queue-epub')?.addEventListener('click', async () => {
    moreMenu?.classList.add('hidden');
    await downloadQueueEpub();
  });

  document.getElementById('queue-kindle')?.addEventListener('click', async () => {
    moreMenu?.classList.add('hidden');
    await sendQueueToKindle();
  });
}

async function downloadQueueEpub() {
  const queue = window.readplayState?.getQueue() || [];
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
      btn.textContent = 'Download EPUB';
    }
  }
}

async function sendQueueToKindle() {
  const queue = window.readplayState?.getQueue() || [];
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
      btn.textContent = 'Send to Kindle';
    }
  }
}

// Player bar
function setupPlayerBar() {
  const playerBar = document.getElementById('global-player-bar');
  const playBtn = document.getElementById('player-play');
  const pauseBtn = document.getElementById('player-pause');
  const prevBtn = document.getElementById('player-prev');
  const nextBtn = document.getElementById('player-next');
  const stopBtn = document.getElementById('player-stop');
  const progressBar = document.getElementById('player-progress-bar');
  const voiceSelect = document.getElementById('player-voice-select');
  const speedSelect = document.getElementById('player-speed-select');

  playBtn?.addEventListener('click', () => {
    const status = window.globalPlayer?.getPlayerStatus();
    if (status?.state === 'paused') {
      window.globalPlayer?.resumePlayback();
    } else {
      window.globalPlayer?.playQueue();
    }
  });

  pauseBtn?.addEventListener('click', () => {
    window.globalPlayer?.pausePlayback();
  });

  prevBtn?.addEventListener('click', () => {
    window.globalPlayer?.previousArticle();
  });

  nextBtn?.addEventListener('click', () => {
    window.globalPlayer?.nextArticle();
  });

  stopBtn?.addEventListener('click', () => {
    window.globalPlayer?.stopPlayback();
  });

  progressBar?.addEventListener('input', (e) => {
    window.globalPlayer?.seekToPercent(parseFloat(e.target.value));
  });

  // Voice select - show only practical voices, prioritize premium
  function populateVoices() {
    if (!voiceSelect) return;
    const voices = speechSynthesis.getVoices().filter(v => v.lang.startsWith('en'));

    // Priority order: Premium/Enhanced first, then common quality voices
    const priorityNames = [
      'Zoe (Premium)', 'Ava (Premium)', 'Samantha (Premium)',
      'Zoe (Enhanced)', 'Ava (Enhanced)', 'Samantha (Enhanced)',
      'Zoe', 'Ava', 'Samantha', 'Daniel', 'Karen'
    ];

    // Filter to only show priority voices that exist
    const priorityVoices = priorityNames
      .map(name => voices.find(v => v.name.includes(name.split(' ')[0]) &&
        (name.includes('Premium') ? v.name.includes('Premium') :
         name.includes('Enhanced') ? v.name.includes('Enhanced') :
         !v.name.includes('Premium') && !v.name.includes('Enhanced'))))
      .filter(Boolean);

    // Remove duplicates
    const uniqueVoices = [...new Map(priorityVoices.map(v => [v.name, v])).values()];
    const voicesToShow = uniqueVoices.length > 0 ? uniqueVoices : voices.slice(0, 5);

    voiceSelect.innerHTML = voicesToShow.map(v => {
      const originalIndex = voices.indexOf(v);
      const label = v.name.replace('Microsoft ', '').replace(' Online (Natural)', '');
      return `<option value="${originalIndex}">${label}</option>`;
    }).join('');

    // Restore saved voice or default to Zoe Premium
    const savedVoice = localStorage.getItem('tts-voice');
    if (savedVoice && voicesToShow.some(v => voices.indexOf(v).toString() === savedVoice)) {
      voiceSelect.value = savedVoice;
    } else {
      const zoeIndex = voices.findIndex(v => v.name.includes('Zoe') && v.name.includes('Premium'));
      if (zoeIndex >= 0) {
        voiceSelect.value = zoeIndex.toString();
        localStorage.setItem('tts-voice', zoeIndex.toString());
      } else if (voicesToShow.length > 0) {
        voiceSelect.value = voices.indexOf(voicesToShow[0]).toString();
      }
    }
  }

  if (speechSynthesis.getVoices().length > 0) {
    populateVoices();
  }
  speechSynthesis.onvoiceschanged = populateVoices;

  voiceSelect?.addEventListener('change', (e) => {
    localStorage.setItem('tts-voice', e.target.value);
    window.globalPlayer?.changeVoice(parseInt(e.target.value));
  });

  // Speed controls
  const savedRate = parseFloat(localStorage.getItem('tts-rate')) || 1.0;
  if (speedSelect) speedSelect.value = savedRate.toString();

  speedSelect?.addEventListener('change', (e) => {
    const rate = parseFloat(e.target.value);
    localStorage.setItem('tts-rate', rate.toString());
    window.globalPlayer?.changeRate(rate);
  });
}

function setupPlayerListeners() {
  const playerBar = document.getElementById('global-player-bar');
  const playBtn = document.getElementById('player-play');
  const pauseBtn = document.getElementById('player-pause');
  const prevBtn = document.getElementById('player-prev');
  const nextBtn = document.getElementById('player-next');
  const nowPlaying = document.getElementById('player-now-playing');
  const progressBar = document.getElementById('player-progress-bar');

  window.globalPlayer?.on('state-changed', ({ state, slug, mode }) => {
    if (state === 'playing') {
      playBtn?.classList.add('hidden');
      pauseBtn?.classList.remove('hidden');
    } else {
      playBtn?.classList.remove('hidden');
      pauseBtn?.classList.add('hidden');
    }

    // Update nav buttons
    const queue = window.readplayState?.getQueue() || [];
    prevBtn?.toggleAttribute('disabled', queue.length <= 1);
    nextBtn?.toggleAttribute('disabled', queue.length <= 1);

    render(); // Re-render to update Now card state
  });

  window.globalPlayer?.on('article-changed', ({ article }) => {
    if (nowPlaying) {
      nowPlaying.textContent = article?.title || 'Not playing';
    }
  });

  window.globalPlayer?.on('progress', ({ percent }) => {
    if (progressBar) {
      progressBar.value = percent;
    }
  });

  window.globalPlayer?.on('queue-complete', () => {
    render();
  });
}

// Stale items check (Phase 6)
function checkStaleItems() {
  const stalePrompt = document.getElementById('stale-prompt');
  if (!stalePrompt) return;

  const dismissed = localStorage.getItem('stale-dismissed');
  const today = new Date().toISOString().split('T')[0];

  // Don't show if dismissed today
  if (dismissed === today) return;

  // Check for stale items (not accessed in 30+ days)
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const staleItems = articles.filter(a => {
    if (a.read) return false;
    const lastAccessed = a.lastAccessed ? new Date(a.lastAccessed) : new Date(a.saved);
    return lastAccessed < thirtyDaysAgo;
  });

  if (staleItems.length > 0) {
    stalePrompt.classList.remove('hidden');
  }
}

// Theme picker
function setupThemePicker() {
  const toggle = document.getElementById('theme-toggle');
  const menu = document.getElementById('theme-menu');
  const buttons = menu?.querySelectorAll('button');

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
    const current = document.documentElement.getAttribute('data-theme') || 'default';
    buttons?.forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-theme') === current);
    });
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
      menu?.classList.add('hidden');
    });
  });

  document.addEventListener('click', () => menu?.classList.add('hidden'));
  updateActiveButton();
}

// Sidebar navigation
function setupSidebarNav() {
  const navItems = document.querySelectorAll('.focus-nav .nav-item[data-section]');

  navItems.forEach(item => {
    item.addEventListener('click', (e) => {
      const section = item.dataset.section;
      const targetId = section === 'now' ? 'now-section' : 'up-next-section';
      const target = document.getElementById(targetId);

      if (target) {
        e.preventDefault();

        // Update active state
        navItems.forEach(nav => nav.classList.remove('active'));
        item.classList.add('active');

        // Scroll to section
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });

        // Highlight the section header briefly
        const header = target.querySelector('.section-title');
        if (header) {
          header.classList.add('highlight-flash');
          setTimeout(() => header.classList.remove('highlight-flash'), 1000);
        }

        // Close mobile sidebar if open
        window.closeMobileSidebar?.();
      }
    });
  });

  // Update active state on scroll
  const sections = document.querySelectorAll('#now-section, #up-next-section');
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const sectionId = entry.target.id;
        const section = sectionId === 'now-section' ? 'now' : 'up-next';
        navItems.forEach(nav => {
          nav.classList.toggle('active', nav.dataset.section === section);
        });
      }
    });
  }, { threshold: 0.3 });

  sections.forEach(section => observer.observe(section));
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

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && sidebar.classList.contains('open')) {
      closeSidebar();
    }
  });

  window.closeMobileSidebar = closeSidebar;
}

// Modal helpers
let modalCallback = null;

function showModal(title, bodyHtml, onConfirm) {
  if (modalTitle) modalTitle.textContent = title;
  if (modalBody) modalBody.innerHTML = bodyHtml;
  modalCallback = onConfirm;
  modal?.classList.remove('hidden');

  const input = modalBody?.querySelector('input');
  if (input) input.focus();

  if (modalConfirm) {
    modalConfirm.onclick = async () => {
      if (modalCallback) await modalCallback();
      hideModal();
    };
  }
}

function hideModal() {
  modal?.classList.add('hidden');
  modalCallback = null;
}

modalCancel?.addEventListener('click', hideModal);

// Utilities
function escapeHtml(str) {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getFaviconUrl(domain) {
  const isP2 = domain.endsWith('.wordpress.com') || domain === 'wordpress.com' || domain.includes('p2');
  return isP2
    ? 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAzMiAzMiI+PHJlY3Qgd2lkdGg9IjMyIiBoZWlnaHQ9IjMyIiBmaWxsPSIjMDAwIi8+PHRleHQgeD0iMTYiIHk9IjIyIiBmb250LWZhbWlseT0ic3lzdGVtLXVpLHNhbnMtc2VyaWYiIGZvbnQtc2l6ZT0iMTYiIGZvbnQtd2VpZ2h0PSJib2xkIiBmaWxsPSIjZmZmIiB0ZXh0LWFuY2hvcj0ibWlkZGxlIj5QMjwvdGV4dD48L3N2Zz4='
    : `https://www.google.com/s2/favicons?domain=${domain}&sz=32`;
}

// Start
init();
