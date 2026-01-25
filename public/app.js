// State
let articles = [];
let folders = [];
let currentFolder = null;
let currentFilter = 'all';
let searchQuery = '';

// Keep lowercase for branding
function capitalize(str) {
  return str;
}

// DOM elements
const articleList = document.getElementById('article-list');
const folderList = document.getElementById('folder-list');
const urlInput = document.getElementById('url-input');
const saveBtn = document.getElementById('save-btn');
const searchInput = document.getElementById('search-input');
const filterBtns = document.querySelectorAll('.filter-btn');
const newFolderBtn = document.getElementById('new-folder-btn');
const digestEpubBtn = document.getElementById('digest-epub-btn');
const digestKindleBtn = document.getElementById('digest-kindle-btn');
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

async function saveArticle(url) {
  const res = await fetch('/api/articles', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url })
  });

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

async function createFolder(name) {
  await fetch('/api/folders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name })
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
      <span>all</span>
      <span class="count">${allCount}</span>
    </li>
    ${folders.map(f => `
      <li class="${currentFolder === f ? 'active' : ''}" data-folder="${f}">
        <span>${capitalize(f)}</span>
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

    return `
      <a href="/reader.html?slug=${a.slug}" class="article-card ${a.read ? 'read' : ''}">
        <div class="article-info">
          <h3>${escapeHtml(a.title)}</h3>
          <div class="article-meta">
            <span>${domain}</span>
            ${a.author ? `<span>${escapeHtml(a.author)}</span>` : ''}
            <span>${readTime} min read</span>
            <span>${capitalize(a.folder)}</span>
          </div>
        </div>
        <div class="article-actions">
          <button class="icon-btn delete-btn" data-slug="${a.slug}" title="Delete">X</button>
        </div>
      </a>
    `;
  }).join('');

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
      await saveArticle(url);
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

  // New folder
  newFolderBtn.addEventListener('click', () => {
    showModal('New Folder', '<input type="text" id="folder-name" placeholder="Folder name...">', async () => {
      const name = document.getElementById('folder-name').value.trim();
      if (name) {
        await createFolder(name);
        await loadFolders();
        render();
      }
    });
  });

  // Digest buttons
  digestEpubBtn.addEventListener('click', () => {
    window.location.href = '/api/digest/epub';
  });

  digestKindleBtn.addEventListener('click', async () => {
    digestKindleBtn.disabled = true;
    digestKindleBtn.textContent = 'Sending...';

    try {
      const res = await fetch('/api/digest/kindle', { method: 'POST' });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error);
      }
      alert('Sent to Kindle!');
    } catch (err) {
      alert('Error: ' + err.message);
    } finally {
      digestKindleBtn.disabled = false;
      digestKindleBtn.textContent = 'Send to Kindle';
    }
  });

  // Modal
  modalCancel.addEventListener('click', hideModal);

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hideModal();
  });

  // Theme picker
  setupThemePicker();

  // Mobile sidebar
  setupMobileSidebar();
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
