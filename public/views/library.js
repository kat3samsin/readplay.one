// Library View - All saved articles
// Extracted from later.html for SPA architecture

const LibraryView = {
  articles: [],
  searchQuery: '',
  listeners: [],

  getHTML() {
    return `
      <header class="later-page-header">
        <h1>Library</h1>
        <div class="later-search">
          <input type="search" id="search-input" placeholder="Search library...">
        </div>
      </header>

      <div id="later-list" class="later-list">
        <div class="later-loading">Loading...</div>
      </div>
    `;
  },

  async init() {
    await this.loadArticles();
    this.render();
    this.setupEventListeners();
  },

  cleanup() {
    this.listeners.forEach(unsub => unsub());
    this.listeners = [];
    this.searchQuery = '';
  },

  async loadArticles() {
    const res = await fetch('/api/articles');
    this.articles = await res.json();
  },

  render() {
    const laterList = document.getElementById('later-list');
    if (!laterList) return;

    const queue = window.readplayState?.getQueue() || [];
    const highlightedSlugs = window.readplayState?.getAllHighlightedSlugs() || [];

    // Later = all unread articles NOT in queue
    // Also show finished articles (read: true) with subtle label
    let filtered = this.articles.filter(a => !queue.includes(a.slug));

    // Apply search
    if (this.searchQuery) {
      const q = this.searchQuery.toLowerCase();
      filtered = filtered.filter(a =>
        a.title.toLowerCase().includes(q) ||
        (a.author && a.author.toLowerCase().includes(q))
      );
    }

    // Sort: unread first, then by saved date (newest first)
    filtered.sort((a, b) => {
      if (a.read !== b.read) return a.read ? 1 : -1;
      return new Date(b.saved) - new Date(a.saved);
    });

    if (filtered.length === 0) {
      laterList.innerHTML = `
        <div class="later-empty">
          <p>Library empty</p>
          <span>Add articles and they'll appear here</span>
        </div>
      `;
      return;
    }

    laterList.innerHTML = filtered.map(article => {
      const domain = new URL(article.url).hostname.replace('www.', '');
      const readTime = Math.ceil(article.word_count / 200);
      const isFinished = article.read;
      const hasHighlights = highlightedSlugs.includes(article.slug);
      const inQueue = queue.includes(article.slug);

      // Status indicators
      let status = '';
      if (isFinished) status = '<span class="later-status finished">Finished</span>';
      else if (hasHighlights) status = '<span class="later-status highlighted">Highlighted</span>';

      return `
        <a href="/reader.html?slug=${article.slug}" class="later-item ${isFinished ? 'finished' : ''}">
          <div class="later-item-info">
            <h3 class="later-item-title">${this.escapeHtml(article.title)}</h3>
            <div class="later-item-meta">
              <span>${domain}</span>
              <span>${readTime} min</span>
              ${status}
            </div>
          </div>
          <div class="later-item-actions">
            <button class="later-item-queue ${inQueue ? 'in-queue' : ''}" data-slug="${article.slug}" title="${inQueue ? 'In queue' : 'Add to Up Next'}">
              ${inQueue
                ? '<span class="add-queue-text">In queue</span>'
                : '<span class="add-queue-text">Add to Up Next</span>'}
            </button>
            <button class="later-item-delete" data-slug="${article.slug}" title="Delete from library">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <line x1="6" y1="6" x2="18" y2="18"/>
                <line x1="18" y1="6" x2="6" y2="18"/>
              </svg>
            </button>
          </div>
        </a>
      `;
    }).join('');

    // Add queue button handlers
    laterList.querySelectorAll('.later-item-queue').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const slug = btn.dataset.slug;

        if (window.readplayState?.isInQueue(slug)) {
          window.readplayState.removeFromQueue(slug);
        } else {
          const result = window.readplayState?.addToQueue(slug);
          if (result && !result.success && result.reason === 'queue-full') {
            alert('Queue is full (7 items max). Remove an item first.');
            return;
          }
        }
        this.render();
        this.updateQueueBadge();
      });
    });

    laterList.querySelectorAll('.later-item-delete').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const slug = btn.dataset.slug;
        if (!slug) return;
        if (!confirm('Delete this article?')) return;

        try {
          await fetch(`/api/articles/${slug}`, { method: 'DELETE' });
          if (window.readplayState?.isInQueue(slug)) {
            window.readplayState.removeFromQueue(slug);
          }
          await this.loadArticles();
          this.render();
          this.updateQueueBadge();
        } catch (err) {
          alert('Failed to delete article');
          console.error(err);
        }
      });
    });
  },

  setupEventListeners() {
    const searchInput = document.getElementById('search-input');
    searchInput?.addEventListener('input', (e) => {
      this.searchQuery = e.target.value;
      this.render();
    });

    // Listen for queue changes
    const unsub = window.readplayState?.on('queue-changed', () => {
      this.render();
      this.updateQueueBadge();
    });
    if (unsub) this.listeners.push(unsub);
  },

  updateQueueBadge() {
    const badge = document.getElementById('up-next-count');
    const queue = window.readplayState?.getQueue() || [];
    if (badge) {
      if (queue.length > 0) {
        badge.textContent = queue.length;
        badge.classList.remove('hidden');
      } else {
        badge.textContent = '';
        badge.classList.add('hidden');
      }
    }
  },

  escapeHtml(str) {
    if (!str) return '';
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
};

window.LibraryView = LibraryView;
