// Up Next View - Queue management
// Spotify analogy: Queue

const UpNextView = {
  articles: [],
  listeners: [],

  getHTML() {
    return `
      <div class="upnext-view">
        <header class="view-header">
          <h1>Up Next</h1>
          <div class="view-header-actions">
            <button id="clear-queue-btn" class="header-btn" title="Clear queue">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
              </svg>
              Clear
            </button>
          </div>
        </header>

        <div id="upnext-content" class="upnext-content">
          <div class="loading">Loading queue...</div>
        </div>
      </div>
    `;
  },

  async init() {
    await this.loadArticles();
    this.render();
    this.setupEventListeners();

    // Listen for queue changes
    const unsub = window.readplayState?.on('queue-changed', async () => {
      await this.loadArticles();
      this.render();
    });
    if (unsub) this.listeners.push(unsub);
  },

  cleanup() {
    this.listeners.forEach(unsub => unsub());
    this.listeners = [];
  },

  async loadArticles() {
    try {
      const res = await fetch('/api/articles');
      this.articles = await res.json();
    } catch (e) {
      console.error('Failed to load articles:', e);
      this.articles = [];
    }
  },

  render() {
    const container = document.getElementById('upnext-content');
    if (!container) return;

    const queue = window.readplayState?.getQueue() || [];
    const nowSlug = window.readplayState?.getNowPlaying();

    if (queue.length === 0) {
      container.innerHTML = `
        <div class="queue-empty">
          <div class="empty-icon">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
              <line x1="8" y1="6" x2="21" y2="6"/>
              <line x1="8" y1="12" x2="21" y2="12"/>
              <line x1="8" y1="18" x2="21" y2="18"/>
              <circle cx="4" cy="6" r="1.5" fill="currentColor"/>
              <circle cx="4" cy="12" r="1.5" fill="currentColor"/>
              <circle cx="4" cy="18" r="1.5" fill="currentColor"/>
            </svg>
          </div>
          <h3>Your reading queue is empty</h3>
          <div class="queue-steps">
            <div class="step">
              <span class="step-num">1</span>
              <span class="step-text">Save articles with "Add Link"</span>
            </div>
            <div class="step">
              <span class="step-num">2</span>
              <span class="step-text">Add them to your queue from Library</span>
            </div>
            <div class="step">
              <span class="step-num">3</span>
              <span class="step-text">Read or listen with TTS</span>
            </div>
          </div>
          <a href="/library" class="empty-btn primary">Browse Library</a>
          <p class="queue-limit-note">Queue limit: 7 items (forces curation)</p>
        </div>
      `;
      return;
    }

    // Build queue list
    const articleMap = new Map(this.articles.map(a => [a.slug, a]));

    container.innerHTML = `
      <div class="queue-list" id="queue-list">
        ${queue.map((slug, index) => {
          const article = articleMap.get(slug);
          if (!article) return '';

          const isNow = slug === nowSlug;
          const readTime = Math.ceil(article.word_count / 200);
          const domain = new URL(article.url).hostname.replace('www.', '');

          return `
            <div class="queue-item ${isNow ? 'is-now' : ''}" data-slug="${slug}" data-index="${index}" draggable="${queue.length > 1}">
              <div class="queue-handle" title="Drag to reorder">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  <circle cx="9" cy="6" r="1.5"/><circle cx="15" cy="6" r="1.5"/>
                  <circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/>
                  <circle cx="9" cy="18" r="1.5"/><circle cx="15" cy="18" r="1.5"/>
                </svg>
              </div>
              <div class="queue-position">
                <img src="https://www.google.com/s2/favicons?sz=32&domain_url=${encodeURIComponent(article.url)}" alt="" referrerpolicy="no-referrer">
              </div>
              <div class="queue-info">
                <a href="/reader.html?slug=${slug}" class="queue-title">${this.escapeHtml(article.title)}</a>
                <div class="queue-meta">
                  <span class="queue-domain">${domain}</span>
                  <span class="queue-time">${readTime} min</span>
                  ${isNow ? '<span class="queue-now-badge">Now Playing</span>' : ''}
                </div>
              </div>
              <div class="queue-actions">
                ${!isNow ? `
                  <button class="queue-play-btn" data-slug="${slug}" title="Play now">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                      <polygon points="5 3 19 12 5 21"/>
                    </svg>
                  </button>
                ` : ''}
                <button class="queue-remove-btn" data-slug="${slug}" title="Remove from queue">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                  </svg>
                </button>
              </div>
            </div>
          `;
        }).join('')}
      </div>

      <div class="queue-footer">
        <span>${queue.length} article${queue.length !== 1 ? 's' : ''} in queue</span>
      </div>
    `;

    this.attachItemListeners();
  },

  setupEventListeners() {
    // Clear queue button
    document.getElementById('clear-queue-btn')?.addEventListener('click', () => {
      if (confirm('Clear the entire queue?')) {
        window.readplayState?.clearQueue();
      }
    });
  },

  attachItemListeners() {
    const list = document.getElementById('queue-list');
    if (!list) return;

    const queue = window.readplayState?.getQueue() || [];

    list.querySelectorAll('.queue-play-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const slug = btn.dataset.slug;
        if (slug) {
          window.readplayState?.setNow(slug);
          window.Router?.navigate(`/reader.html?slug=${slug}`);
        }
      });
    });

    list.querySelectorAll('.queue-remove-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const slug = btn.dataset.slug;
        if (slug) {
          window.readplayState?.removeFromQueue(slug);
        }
      });
    });

    let dragSourceIndex = null;
    const clearDragIndicators = () => {
      list.querySelectorAll('.queue-item').forEach(el => {
        el.classList.remove('dragover-before', 'dragover-after');
      });
    };

    list.querySelectorAll('.queue-item').forEach(item => {
      item.addEventListener('click', (e) => {
        if (e.target.closest('button') || e.target.closest('a')) return;
        const slug = item.dataset.slug;
        if (slug) {
          window.readplayState?.setNow(slug);
          window.Router?.navigate(`/reader.html?slug=${slug}`);
        }
      });

      item.addEventListener('dragstart', (e) => {
        dragSourceIndex = parseInt(item.dataset.index || '0', 10);
        item.classList.add('dragging');
        e.dataTransfer?.setData('text/plain', dragSourceIndex.toString());
        e.dataTransfer?.setDragImage?.(item, 20, 20);
      });

      item.addEventListener('dragend', () => {
        item.classList.remove('dragging');
        clearDragIndicators();
        dragSourceIndex = null;
      });

      item.addEventListener('dragover', (e) => {
        if (dragSourceIndex === null) return;
        e.preventDefault();
        clearDragIndicators();
        const bounds = item.getBoundingClientRect();
        const offset = e.clientY - bounds.top;
        const halfway = bounds.height / 2;
        if (offset < halfway) {
          item.classList.add('dragover-before');
        } else {
          item.classList.add('dragover-after');
        }
      });

      item.addEventListener('dragleave', () => {
        item.classList.remove('dragover-before', 'dragover-after');
      });

      item.addEventListener('drop', (e) => {
        if (dragSourceIndex === null) return;
        e.preventDefault();
        const targetIndex = parseInt(item.dataset.index || '0', 10);
        const bounds = item.getBoundingClientRect();
        const offset = e.clientY - bounds.top;
        const halfway = bounds.height / 2;

        let insertIndex = targetIndex;
        if (offset >= halfway) {
          insertIndex = targetIndex + 1;
        }

        const queueLength = queue.length;
        if (insertIndex > queueLength) insertIndex = queueLength;

        let finalIndex = insertIndex;
        if (dragSourceIndex < finalIndex) finalIndex -= 1;

        finalIndex = Math.max(0, Math.min(queueLength - 1, finalIndex));

        if (finalIndex !== dragSourceIndex) {
          window.readplayState?.reorderQueue(dragSourceIndex, finalIndex);
        }

        clearDragIndicators();
        dragSourceIndex = null;
      });
    });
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

window.UpNextView = UpNextView;
