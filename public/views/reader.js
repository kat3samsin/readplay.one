// Reader View - Article reading with TTS, highlights, progress
// Adapted from reader.js for SPA architecture

const ReaderView = {
  slug: null,
  article: null,
  highlights: [],
  listeners: [],

  // Reading progress state
  readingProgress: {
    currentIndex: 0,
    totalElements: 0,
    percentage: 0
  },
  lastSavedElementIndex: -1,
  progressSaveInterval: null,
  readingProgressObserver: null,

  // Finished prompt state
  finishedPromptShown: false,
  finishedPromptDismissed: false,

  getHTML(params) {
    return `
      <div class="reader-view">
        <header class="reader-header">
          <!-- Center: Article title (muted context) -->
          <div id="reader-title-context" class="reader-title-context"></div>

          <!-- Right: Reading controls only -->
          <div class="reader-actions">
            <!-- Text Options -->
            <div class="reader-action-wrapper">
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
            </div>

            <!-- Theme toggle -->
            <div class="reader-theme-picker reader-action-wrapper">
              <button id="reader-theme-toggle" class="reader-action-btn" aria-label="Theme" title="Theme">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <circle cx="12" cy="12" r="10"/>
                  <circle cx="12" cy="12" r="4"/>
                  <line x1="21.17" y1="8" x2="12" y2="8"/>
                  <line x1="3.95" y1="6.06" x2="8.54" y2="14"/>
                  <line x1="10.88" y1="21.94" x2="15.46" y2="14"/>
                </svg>
              </button>
              <div id="reader-theme-menu" class="reader-popover theme-menu hidden">
                <button data-theme="default">Cloud Dancer</button>
                <button data-theme="claude-code">Claude Code</button>
                <button data-theme="one-dark">One Dark Pro</button>
                <button data-theme="dracula">Dracula</button>
                <button data-theme="github-dark">GitHub Dark</button>
                <button data-theme="monokai">Monokai</button>
                <button data-theme="nord">Nord</button>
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
              <button id="delete-btn" class="overflow-item overflow-danger">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                </svg>
                <span>Delete</span>
              </button>
            </div>
          </div>
        </header>

        <div class="progress-bar">
          <div class="progress-fill" id="progress"></div>
        </div>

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

          <!-- Sidecar backdrop (tap to dismiss) -->
          <div id="sidecar-backdrop" class="sidecar-backdrop hidden"></div>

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
      </div>
    `;
  },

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
    this.setupReaderThemePicker();
    this.setupSidecar();
    this.setupHighlighter();
    this.setupFinishedPrompt();
    this.setupPlayerIntegration();
  },

  cleanup() {
    // Save progress before leaving
    this.stopProgressSaveInterval();

    // Detach player DOM
    window.globalPlayer?.detachDOM();

    // Remove listeners
    this.listeners.forEach(unsub => unsub());
    this.listeners = [];

    // Disconnect observer
    if (this.readingProgressObserver) {
      this.readingProgressObserver.disconnect();
      this.readingProgressObserver = null;
    }

    // Clear interval
    if (this.progressSaveInterval) {
      clearInterval(this.progressSaveInterval);
      this.progressSaveInterval = null;
    }
  },

  async loadArticle() {
    const res = await fetch(`/api/articles/${this.slug}`);
    if (!res.ok) {
      window.Router?.navigate('/');
      return;
    }

    this.article = await res.json();

    // Set this article as "Now"
    if (window.readplayState?.setNow) {
      window.readplayState.setNow(this.slug);
    }

    this.renderArticle();
  },

  getFolderDisplayName(folder) {
    const displayNames = {
      'inbox': 'Inbox',
      'read': 'Read',
      'archived': 'Archived'
    };
    return displayNames[folder] || folder.charAt(0).toUpperCase() + folder.slice(1);
  },

  async updateArticle(updates) {
    await fetch(`/api/articles/${this.slug}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates)
    });
  },

  renderArticle() {
    const article = this.article;
    if (!article) return;

    const titleEl = document.getElementById('article-title');
    const authorEl = document.getElementById('article-author');
    const dateEl = document.getElementById('article-date');
    const urlEl = document.getElementById('article-url');
    const statsEl = document.getElementById('article-stats');
    const contentEl = document.getElementById('article-content');
    const markReadBtn = document.getElementById('mark-read-btn');
    const deleteBtn = document.getElementById('delete-btn');

    document.title = article.title + ' | ReadPlay';
    if (titleEl) titleEl.textContent = article.title;
    if (authorEl) authorEl.textContent = article.author || '';

    // Set title context in header (truncated)
    const titleContext = document.getElementById('reader-title-context');
    if (titleContext) {
      titleContext.textContent = article.title;
      titleContext.title = article.title; // Full title on hover
    }

    // Format published date
    const displayDate = article.published || article.saved;
    if (displayDate && dateEl) {
      const date = new Date(displayDate);
      dateEl.textContent = date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      });
    }

    if (urlEl) {
      urlEl.href = article.url;
      urlEl.textContent = new URL(article.url).hostname.replace('www.', '');
    }

    const readTime = Math.ceil(article.word_count / 200);
    if (statsEl) statsEl.textContent = `${article.word_count.toLocaleString()} words / ${readTime} min`;

    // Convert content and render
    const cleanContent = this.stripEmbeddedToc(article.content);
    if (contentEl) contentEl.innerHTML = this.markdownToHtml(cleanContent);

    // Index content elements for progress tracking
    this.indexContentElements();

    // Restore scroll position
    this.restoreScrollPosition();

    // Set up progress tracking
    this.setupReadingProgressObserver();
    this.startProgressSaveInterval();

    // Update buttons
    if (markReadBtn) markReadBtn.textContent = article.read ? 'Mark Unread' : 'Mark Read';
    if (deleteBtn) {
      deleteBtn.classList.toggle('hidden', article.folder !== 'read');
    }

    // Apply font preferences
    this.applyFontPreferences();
  },

  // Content processing methods
  stripEmbeddedToc(md) {
    const lines = md.split('\n');
    const contentLines = [];
    let inTocBlock = false;
    let consecutiveTocLines = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      const isTocLine = /^-\s*\[.+?\]\(#.+?\)$/.test(line);

      if (isTocLine) {
        consecutiveTocLines++;
        inTocBlock = consecutiveTocLines >= 2;
        if (inTocBlock) continue;
      } else if (line === '' && inTocBlock) {
        continue;
      } else {
        if (consecutiveTocLines === 1) {
          contentLines.push(lines[i - 1]);
        }
        consecutiveTocLines = 0;
        inTocBlock = false;
        contentLines.push(lines[i]);
      }
    }

    return contentLines.join('\n');
  },

  markdownToHtml(md) {
    let cleaned = md
      .replace(/\\([.!#()\[\]\\])/g, '$1')
      .replace(/\\_/g, '_');

    cleaned = cleaned
      .replace(/\n\n(\d+)\n\n(?=\d+\n\n|`)/g, '\n')
      .replace(/^(\d+)\n\n/gm, '');

    cleaned = cleaned.replace(
      /(`[^`\n]+`\s*)+(\n\n?`[^`\n]+`\s*)+/g,
      (match) => {
        const lines = match.split(/\n+/).filter(l => l.trim());
        const codeLines = lines.map(line =>
          line.replace(/`([^`]*)`/g, '$1').trim()
        ).filter(l => l);

        if (codeLines.length > 0) {
          return '\n\n```\n' + codeLines.join('\n') + '\n```\n\n';
        }
        return match;
      }
    );

    if (typeof marked !== 'undefined') {
      marked.setOptions({ breaks: true, gfm: true });
      let html = marked.parse(cleaned);

      html = html.replace(/<h([1-6])>(.+?)<\/h\1>/g, (match, level, text) => {
        const slug = text
          .replace(/<[^>]+>/g, '')
          .toLowerCase()
          .replace(/[^\w\s-]/g, '')
          .replace(/\s+/g, '-')
          .replace(/^-+|-+$/g, '');
        return `<h${level} id="${slug}">${text}</h${level}>`;
      });

      return html;
    }

    return cleaned
      .replace(/^### (.+)$/gm, '<h3>$1</h3>')
      .replace(/^## (.+)$/gm, '<h2>$1</h2>')
      .replace(/^# (.+)$/gm, '<h1>$1</h1>')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank">$1</a>')
      .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1">')
      .replace(/\n\n+/g, '</p><p>')
      .replace(/^/, '<p>')
      .replace(/$/, '</p>');
  },

  // Progress tracking
  indexContentElements() {
    const contentEl = document.getElementById('article-content');
    if (!contentEl) return;

    const elements = contentEl.querySelectorAll('p, h1, h2, h3, h4, h5, h6, li, blockquote');
    elements.forEach((el, index) => {
      el.setAttribute('data-index', index.toString());
    });

    this.readingProgress.totalElements = elements.length;
  },

  restoreScrollPosition() {
    if (!this.article?.progress?.elementIndex) return;

    const contentEl = document.getElementById('article-content');
    if (!contentEl) return;

    const elementIndex = this.article.progress.elementIndex;
    const targetElement = contentEl.querySelector(`[data-index="${elementIndex}"]`);
    if (!targetElement) return;

    this.readingProgress.currentIndex = elementIndex;
    this.lastSavedElementIndex = elementIndex;

    requestAnimationFrame(() => {
      targetElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  },

  setupReadingProgressObserver() {
    if (this.readingProgressObserver) {
      this.readingProgressObserver.disconnect();
    }

    const contentEl = document.getElementById('article-content');
    if (!contentEl) return;

    const elements = contentEl.querySelectorAll('[data-index]');
    if (elements.length === 0) return;

    const visibleElements = new Map();

    this.readingProgressObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const index = parseInt(entry.target.getAttribute('data-index'), 10);

          if (entry.isIntersecting) {
            visibleElements.set(index, entry.boundingClientRect.top);
          } else {
            visibleElements.delete(index);
          }
        });

        if (visibleElements.size > 0) {
          let topmostIndex = -1;
          let closestToTop = Infinity;

          visibleElements.forEach((top, index) => {
            const distanceFromTop = Math.abs(top);
            if (distanceFromTop < closestToTop || (distanceFromTop === closestToTop && index < topmostIndex)) {
              closestToTop = distanceFromTop;
              topmostIndex = index;
            }
          });

          if (topmostIndex >= 0) {
            this.updateReadingProgress(topmostIndex);
          }
        }
      },
      {
        rootMargin: '0px 0px -70% 0px',
        threshold: [0, 0.1, 0.5, 1]
      }
    );

    elements.forEach((el) => {
      this.readingProgressObserver.observe(el);
    });
  },

  updateReadingProgress(currentIndex) {
    this.readingProgress.currentIndex = currentIndex;
    this.readingProgress.percentage = this.readingProgress.totalElements > 0
      ? Math.round(((currentIndex + 1) / this.readingProgress.totalElements) * 100)
      : 0;
    this.readingProgress.percentage = Math.max(0, Math.min(100, this.readingProgress.percentage));
  },

  async saveReadingProgress() {
    const currentIndex = this.readingProgress.currentIndex;

    if (currentIndex === this.lastSavedElementIndex) return;
    if (currentIndex === 0 && this.lastSavedElementIndex === -1) {
      if (window.scrollY < 100) return;
    }

    try {
      await this.updateArticle({
        progress: {
          elementIndex: currentIndex,
          percent: this.readingProgress.percentage
        }
      });
      this.lastSavedElementIndex = currentIndex;
    } catch (err) {
      console.error('Failed to save reading progress:', err);
    }
  },

  startProgressSaveInterval() {
    if (this.progressSaveInterval) {
      clearInterval(this.progressSaveInterval);
    }
    this.progressSaveInterval = setInterval(() => this.saveReadingProgress(), 15000);
  },

  stopProgressSaveInterval() {
    if (this.progressSaveInterval) {
      clearInterval(this.progressSaveInterval);
      this.progressSaveInterval = null;
    }
    this.saveReadingProgress();
  },

  // Font preferences
  applyFontPreferences() {
    const savedSize = localStorage.getItem('reader-font-size') || 'medium';
    const savedFamily = localStorage.getItem('reader-font-family') || 'mono';
    const savedWidth = localStorage.getItem('reader-width') || 'medium';
    const savedSpacing = localStorage.getItem('reader-spacing') || 'medium';

    this.setFontSize(savedSize);
    this.setFontFamily(savedFamily);
    this.setWidth(savedWidth);
    this.setSpacing(savedSpacing);
  },

  setFontSize(size) {
    const contentEl = document.getElementById('article-content');
    if (!contentEl) return;

    const sizes = ['small', 'medium', 'large', 'xlarge'];
    const labels = ['S', 'M', 'L', 'XL'];
    const index = sizes.indexOf(size);

    contentEl.classList.remove(...sizes.map(s => `font-size-${s}`));
    contentEl.classList.add(`font-size-${size}`);

    const label = document.getElementById('font-size-label');
    if (label) label.textContent = labels[index] || 'M';

    localStorage.setItem('reader-font-size', size);
  },

  setFontFamily(family) {
    const contentEl = document.getElementById('article-content');
    if (!contentEl) return;

    contentEl.classList.remove('font-mono', 'font-serif', 'font-sans');
    contentEl.classList.add(`font-${family}`);

    const picker = document.getElementById('font-family-picker');
    if (picker) {
      picker.querySelectorAll('.font-family-option').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.font === family);
      });
    }

    localStorage.setItem('reader-font-family', family);
  },

  setWidth(width) {
    const widths = ['narrow', 'medium', 'wide', 'full'];
    const labels = ['S', 'M', 'L', 'XL'];
    const index = widths.indexOf(width);

    const readerContent = document.querySelector('.reader-content');
    if (readerContent) {
      readerContent.classList.remove(...widths.map(w => `width-${w}`));
      readerContent.classList.add(`width-${width}`);
    }

    const label = document.getElementById('width-label');
    if (label) label.textContent = labels[index] || 'M';

    localStorage.setItem('reader-width', width);
  },

  setSpacing(spacing) {
    const contentEl = document.getElementById('article-content');
    if (!contentEl) return;

    const spacings = ['compact', 'medium', 'relaxed', 'loose'];
    const labels = ['S', 'M', 'L', 'XL'];
    const index = spacings.indexOf(spacing);

    contentEl.classList.remove(...spacings.map(s => `spacing-${s}`));
    contentEl.classList.add(`spacing-${spacing}`);

    const label = document.getElementById('spacing-label');
    if (label) label.textContent = labels[index] || 'M';

    localStorage.setItem('reader-spacing', spacing);
  },

  // Event listeners
  setupEventListeners() {
    const self = this;

    // Progress bar update on scroll + header fade
    const updateProgress = () => {
      const progressEl = document.getElementById('progress');
      const headerEl = document.querySelector('.reader-header');
      if (!progressEl) return;

      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const progress = (scrollTop / docHeight) * 100;
      progressEl.style.width = `${Math.min(100, Math.max(0, progress))}%`;

      // Fade header when scrolled past threshold
      headerEl?.classList.toggle('scrolled', scrollTop > 100);

      if (progress >= 95 && !this.article?.read) {
        document.getElementById('mark-read-btn')?.classList.add('highlight-action');
      }

      this.checkArticleFinished('scroll');
    };

    window.addEventListener('scroll', updateProgress);
    this.listeners.push(() => window.removeEventListener('scroll', updateProgress));

    // Font controls
    const sizes = ['small', 'medium', 'large', 'xlarge'];
    document.getElementById('font-size-decrease')?.addEventListener('click', () => {
      const current = localStorage.getItem('reader-font-size') || 'medium';
      const index = sizes.indexOf(current);
      if (index > 0) this.setFontSize(sizes[index - 1]);
    });
    document.getElementById('font-size-increase')?.addEventListener('click', () => {
      const current = localStorage.getItem('reader-font-size') || 'medium';
      const index = sizes.indexOf(current);
      if (index < sizes.length - 1) this.setFontSize(sizes[index + 1]);
    });

    // Font family
    document.getElementById('font-family-picker')?.querySelectorAll('.font-family-option').forEach(btn => {
      btn.addEventListener('click', () => this.setFontFamily(btn.dataset.font));
    });

    // Width controls
    const widths = ['narrow', 'medium', 'wide', 'full'];
    document.getElementById('width-decrease')?.addEventListener('click', () => {
      const current = localStorage.getItem('reader-width') || 'medium';
      const index = widths.indexOf(current);
      if (index > 0) this.setWidth(widths[index - 1]);
    });
    document.getElementById('width-increase')?.addEventListener('click', () => {
      const current = localStorage.getItem('reader-width') || 'medium';
      const index = widths.indexOf(current);
      if (index < widths.length - 1) this.setWidth(widths[index + 1]);
    });

    // Spacing controls
    const spacings = ['compact', 'medium', 'relaxed', 'loose'];
    document.getElementById('spacing-decrease')?.addEventListener('click', () => {
      const current = localStorage.getItem('reader-spacing') || 'medium';
      const index = spacings.indexOf(current);
      if (index > 0) this.setSpacing(spacings[index - 1]);
    });
    document.getElementById('spacing-increase')?.addEventListener('click', () => {
      const current = localStorage.getItem('reader-spacing') || 'medium';
      const index = spacings.indexOf(current);
      if (index < spacings.length - 1) this.setSpacing(spacings[index + 1]);
    });

    // Move folder
    document.getElementById('move-folder')?.addEventListener('change', async (e) => {
      if (e.target.value) {
        await this.updateArticle({ folder: e.target.value });
        this.article.folder = e.target.value;
      }
    });

    // Mark read (from overflow menu)
    document.getElementById('mark-read-btn')?.addEventListener('click', async () => {
      document.getElementById('reader-overflow-menu')?.classList.add('hidden');

      const newRead = !this.article.read;
      const updates = { read: newRead };

      if (newRead && this.article.folder !== 'read') {
        updates.folder = 'read';
      }

      await this.updateArticle(updates);
      this.article.read = newRead;
      if (updates.folder) {
        this.article.folder = updates.folder;
      }

      // Update button text
      const btn = document.getElementById('mark-read-btn');
      const span = btn?.querySelector('span');
      if (span) span.textContent = this.article.read ? 'Mark as unread' : 'Mark as read';

      this.showToast(this.article.read ? 'Marked as read' : 'Marked as unread');
    });

    // EPUB (from overflow menu)
    document.getElementById('epub-btn')?.addEventListener('click', () => {
      document.getElementById('reader-overflow-menu')?.classList.add('hidden');
      window.location.href = `/api/articles/${this.slug}/epub`;
    });

    // Kindle (from overflow menu)
    document.getElementById('kindle-btn')?.addEventListener('click', async () => {
      document.getElementById('reader-overflow-menu')?.classList.add('hidden');

      this.showToast('Sending to Kindle...');

      try {
        const res = await fetch(`/api/articles/${this.slug}/kindle`, { method: 'POST' });
        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error);
        }
        this.showToast('Sent to Kindle!');
      } catch (err) {
        this.showToast('Error: ' + err.message, 'error');
      }
    });

    // Delete (from overflow menu)
    document.getElementById('delete-btn')?.addEventListener('click', async () => {
      document.getElementById('reader-overflow-menu')?.classList.add('hidden');

      if (confirm('Delete this article?')) {
        await fetch(`/api/articles/${this.slug}`, { method: 'DELETE' });
        window.Router?.navigate('/');
      }
    });

    // Save progress on visibility change
    const handleVisibilityChange = () => {
      if (document.hidden) {
        this.saveReadingProgress();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    this.listeners.push(() => document.removeEventListener('visibilitychange', handleVisibilityChange));
  },

  setupReadingOptions() {
    const textToggle = document.getElementById('text-options-toggle');
    const textMenu = document.getElementById('text-options-menu');
    const overflowBtn = document.getElementById('reader-overflow-btn');
    const overflowMenu = document.getElementById('reader-overflow-menu');

    const closeAllMenus = () => {
      textMenu?.classList.add('hidden');
      overflowMenu?.classList.add('hidden');
      document.getElementById('reader-theme-menu')?.classList.add('hidden');
    };

    // Text options popover
    textToggle?.addEventListener('click', (e) => {
      e.stopPropagation();
      document.getElementById('reader-theme-menu')?.classList.add('hidden');
      overflowMenu?.classList.add('hidden');
      textMenu?.classList.toggle('hidden');
    });

    textMenu?.addEventListener('click', (e) => e.stopPropagation());

    // Overflow menu
    overflowBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeSidecar();
      textMenu?.classList.add('hidden');
      document.getElementById('reader-theme-menu')?.classList.add('hidden');
      overflowMenu?.classList.toggle('hidden');
    });

    overflowMenu?.addEventListener('click', (e) => e.stopPropagation());

    // Close on outside click
    document.addEventListener('click', closeAllMenus);
    this.listeners.push(() => document.removeEventListener('click', closeAllMenus));

    // Open original link
    document.getElementById('open-original-btn')?.addEventListener('click', () => {
      if (this.article?.url) {
        window.open(this.article.url, '_blank');
      }
      closeAllMenus();
    });

    // Move to folder
    document.getElementById('move-folder-btn')?.addEventListener('click', () => {
      this.showFolderPicker();
      closeAllMenus();
    });
  },

  setupReaderThemePicker() {
    const toggle = document.getElementById('reader-theme-toggle');
    const menu = document.getElementById('reader-theme-menu');
    if (!toggle || !menu) return;

    const buttons = menu.querySelectorAll('button');

    const setTheme = (theme) => {
      if (theme === 'default') {
        document.documentElement.removeAttribute('data-theme');
      } else {
        document.documentElement.setAttribute('data-theme', theme);
      }
      localStorage.setItem('theme', theme);
      updateActiveButton();
    };

    const updateActiveButton = () => {
      const current = document.documentElement.getAttribute('data-theme') || 'default';
      buttons.forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-theme') === current);
      });
    };

    const handleToggle = (e) => {
      e.stopPropagation();
      document.getElementById('text-options-menu')?.classList.add('hidden');
      document.getElementById('reader-overflow-menu')?.classList.add('hidden');
      this.closeSidecar();
      updateActiveButton();
      menu.classList.toggle('hidden');
    };

    const handleOption = (e) => {
      e.stopPropagation();
      const theme = e.currentTarget.getAttribute('data-theme');
      if (theme) setTheme(theme);
      menu.classList.add('hidden');
    };

    const handleOutside = (e) => {
      if (!menu.contains(e.target) && e.target !== toggle) {
        menu.classList.add('hidden');
      }
    };

    toggle.addEventListener('click', handleToggle);
    buttons.forEach(btn => btn.addEventListener('click', handleOption));
    document.addEventListener('click', handleOutside);
    updateActiveButton();

    this.listeners.push(() => {
      toggle.removeEventListener('click', handleToggle);
      buttons.forEach(btn => btn.removeEventListener('click', handleOption));
      document.removeEventListener('click', handleOutside);
    });
  },

  async showFolderPicker() {
    const res = await fetch('/api/folders');
    const folders = await res.json();

    const modal = document.createElement('div');
    modal.className = 'folder-picker-modal';
    modal.innerHTML = `
      <div class="folder-picker-content">
        <div class="folder-picker-header">
          <span>Move to folder</span>
          <button class="folder-picker-close">&times;</button>
        </div>
        <div class="folder-picker-list">
          ${folders.map(f => `
            <button class="folder-picker-item ${this.article?.folder === f ? 'current' : ''}" data-folder="${f}">
              ${this.getFolderDisplayName(f)}
              ${this.article?.folder === f ? '<span class="current-badge">Current</span>' : ''}
            </button>
          `).join('')}
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    modal.querySelector('.folder-picker-close')?.addEventListener('click', () => modal.remove());
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.remove();
    });

    modal.querySelectorAll('.folder-picker-item').forEach(btn => {
      btn.addEventListener('click', async () => {
        const folder = btn.dataset.folder;
        if (folder && folder !== this.article?.folder) {
          await this.updateArticle({ folder });
          this.article.folder = folder;
          this.showToast(`Moved to ${this.getFolderDisplayName(folder)}`);
        }
        modal.remove();
      });
    });
  },

  // Player integration
  setupPlayerIntegration() {
    if (!window.globalPlayer) return;

    // Check if already playing this article - attach DOM for highlighting
    const status = window.globalPlayer.getPlayerStatus();
    const contentEl = document.getElementById('article-content');

    if (status.slug === this.slug && status.state !== 'stopped' && contentEl) {
      window.globalPlayer.attachDOMToPlayback(contentEl, this.slug);
    }

    // Listen for article changes (queue navigation)
    const unsub = window.globalPlayer.on('article-changed', ({ slug: newSlug }) => {
      if (newSlug && newSlug !== this.slug) {
        setTimeout(() => {
          window.Router?.navigate(`/reader.html?slug=${newSlug}`);
        }, 500);
      }
    });
    if (unsub) this.listeners.push(unsub);
  },

  // Finished prompt
  setupFinishedPrompt() {
    const yesBtn = document.getElementById('finished-yes');
    const noBtn = document.getElementById('finished-no');

    yesBtn?.addEventListener('click', async () => {
      await this.updateArticle({ read: true, progress: null });
      this.article.read = true;
      this.article.progress = null;

      document.getElementById('mark-read-btn').textContent = 'Mark Unread';
      document.getElementById('mark-read-btn')?.classList.remove('highlight-action');

      if (this.article.folder !== 'read') {
        await this.updateArticle({ folder: 'read' });
        this.article.folder = 'read';
        document.getElementById('delete-btn')?.classList.remove('hidden');
      }

      this.hideFinishedPrompt();
      this.finishedPromptDismissed = true;

      if (window.readplayState?.isInQueue(this.slug)) {
        const queue = window.readplayState.getQueue();
        const position = queue.indexOf(this.slug);
        window.readplayState.removeFromQueue(this.slug);

        if (position === 0) {
          const newQueue = window.readplayState.getQueue();
          if (newQueue.length > 0) {
            this.showWhatsNext(newQueue[0]);
            return;
          }
        }
      }

      this.showToast('Marked as read!');
    });

    noBtn?.addEventListener('click', () => {
      this.hideFinishedPrompt();
      this.finishedPromptDismissed = true;
    });
  },

  showFinishedPrompt() {
    if (this.finishedPromptShown || this.finishedPromptDismissed || this.article?.read) return;

    const prompt = document.getElementById('finished-prompt');
    if (!prompt) return;

    this.finishedPromptShown = true;
    prompt.classList.remove('hidden');
  },

  hideFinishedPrompt() {
    const prompt = document.getElementById('finished-prompt');
    if (prompt) prompt.classList.add('hidden');
    this.finishedPromptShown = false;
  },

  checkArticleFinished(source = 'scroll') {
    if (this.article?.read || this.finishedPromptDismissed) return;

    if (source === 'scroll') {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const progress = docHeight > 0 ? (scrollTop / docHeight) * 100 : 0;

      if (progress >= 98) {
        this.showFinishedPrompt();
      }
    }
  },

  async showWhatsNext(nextSlug) {
    try {
      const res = await fetch(`/api/articles/${nextSlug}`);
      if (!res.ok) {
        this.showToast('Marked as read!');
        return;
      }

      const nextArticle = await res.json();
      const domain = new URL(nextArticle.url).hostname.replace('www.', '');
      const readTime = Math.ceil(nextArticle.word_count / 200);

      const prompt = document.createElement('div');
      prompt.className = 'whats-next-prompt';
      prompt.innerHTML = `
        <div class="whats-next-content">
          <div class="whats-next-header">
            <span class="whats-next-label">What's Next</span>
            <button class="whats-next-close" aria-label="Close">&times;</button>
          </div>
          <div class="whats-next-article">
            <h4>${this.escapeHtml(nextArticle.title)}</h4>
            <div class="whats-next-meta">${domain} · ${readTime} min</div>
          </div>
          <div class="whats-next-actions">
            <a href="/reader.html?slug=${nextSlug}" class="whats-next-btn primary">Continue Reading</a>
            <button class="whats-next-btn play">Play</button>
            <a href="/" class="whats-next-btn secondary">Back to Dashboard</a>
          </div>
        </div>
      `;

      document.body.appendChild(prompt);

      prompt.querySelector('.whats-next-close')?.addEventListener('click', () => prompt.remove());
      prompt.querySelector('.whats-next-btn.play')?.addEventListener('click', () => {
        window.globalPlayer?.playQueue();
        prompt.remove();
      });
    } catch {
      this.showToast('Marked as read!');
    }
  },

  showToast(message, type = 'info') {
    const existing = document.querySelector('.tts-toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.className = `tts-toast tts-toast-${type}`;
    toast.textContent = message;
    toast.style.cssText = `
      position: fixed;
      bottom: 80px;
      left: 50%;
      transform: translateX(-50%);
      padding: 0.75rem 1.5rem;
      background: var(--color-surface);
      border: 1px solid ${type === 'error' ? 'var(--color-danger)' : 'var(--color-border)'};
      border-radius: 0.5rem;
      color: ${type === 'error' ? 'var(--color-danger)' : 'var(--color-text-primary)'};
      font-size: 0.875rem;
      z-index: 300;
      box-shadow: 0 4px 12px rgba(0,0,0,0.2);
    `;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 4000);
  },

  // Unified Sidecar: TOC, Up Next, or Highlights (one at a time)
  activeSidecarPanel: null,

  setupSidecar() {
    const sidecar = document.getElementById('reader-sidecar');
    const backdrop = document.getElementById('sidecar-backdrop');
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

    // Click backdrop to dismiss
    backdrop?.addEventListener('click', () => this.closeSidecar());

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
    const unsub = window.readplayState?.on('queue-changed', () => {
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
    const backdrop = document.getElementById('sidecar-backdrop');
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
    backdrop?.classList.remove('hidden');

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
    const backdrop = document.getElementById('sidecar-backdrop');
    const toggleToc = document.getElementById('toggle-toc');
    const toggleUpNext = document.getElementById('toggle-upnext');
    const toggleHighlights = document.getElementById('toggle-highlights');

    this.activeSidecarPanel = null;
    sidecar?.classList.add('hidden');
    backdrop?.classList.add('hidden');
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

  updateUpNextBadge() {
    const badge = document.getElementById('upnext-count');
    const queue = window.readplayState?.getQueue() || [];
    // Show count minus current article (up next, not now)
    const upNextCount = Math.max(0, queue.length - 1);
    if (badge) {
      badge.textContent = upNextCount > 0 ? upNextCount.toString() : '';
    }
  },

  renderUpNextList() {
    const container = document.getElementById('upnext-list');
    if (!container) return;

    const queue = window.readplayState?.getQueue() || [];
    const currentIndex = queue.indexOf(this.slug);

    if (queue.length <= 1) {
      container.innerHTML = `
        <div class="upnext-empty">
          <p>Queue empty</p>
          <a href="/later.html">Add from Library</a>
        </div>
      `;
      return;
    }

    // Show items after current (or all if current not in queue)
    const upNext = currentIndex >= 0 ? queue.slice(currentIndex + 1) : queue;

    if (upNext.length === 0) {
      container.innerHTML = `
        <div class="upnext-empty">
          <p>End of queue</p>
          <a href="/later.html">Add more</a>
        </div>
      `;
      return;
    }

    // Fetch article details for queue items
    this.renderUpNextItems(container, upNext);
  },

  async renderUpNextItems(container, slugs) {
    // Simple render with slugs first, then enhance with article data
    container.innerHTML = slugs.map((slug, i) => `
      <a href="/reader.html?slug=${slug}" class="upnext-item" data-slug="${slug}">
        <span class="upnext-position">${i + 1}</span>
        <span class="upnext-title">Loading...</span>
      </a>
    `).join('');

    // Fetch article data
    try {
      const res = await fetch('/api/articles');
      const articles = await res.json();
      const articleMap = new Map(articles.map(a => [a.slug, a]));

      container.innerHTML = slugs.map((slug, i) => {
        const article = articleMap.get(slug);
        if (!article) return '';

        const readTime = Math.ceil(article.word_count / 200);
        return `
          <a href="/reader.html?slug=${slug}" class="upnext-item" data-slug="${slug}">
            <span class="upnext-position">${i + 1}</span>
            <div class="upnext-info">
              <span class="upnext-title">${this.escapeHtml(article.title)}</span>
              <span class="upnext-meta">${readTime} min</span>
            </div>
          </a>
        `;
      }).join('');
    } catch (e) {
      console.error('Failed to load up next articles:', e);
    }
  },

  // Highlights
  setupHighlighter() {
    this.loadHighlights();

    const highlightBtn = document.getElementById('highlight-btn');
    const contentEl = document.getElementById('article-content');

    // Show floating button on text selection
    const handleMouseUp = (e) => {
      const selection = window.getSelection();
      const text = selection.toString().trim();

      if (text.length > 0 && contentEl?.contains(selection.anchorNode)) {
        const range = selection.getRangeAt(0);
        const rect = range.getBoundingClientRect();

        highlightBtn.style.top = `${rect.top + window.scrollY - 40}px`;
        highlightBtn.style.left = `${rect.left + (rect.width / 2) - 20}px`;
        highlightBtn.classList.remove('hidden');
      } else if (!highlightBtn?.contains(e.target)) {
        highlightBtn?.classList.add('hidden');
      }
    };

    document.addEventListener('mouseup', handleMouseUp);
    this.listeners.push(() => document.removeEventListener('mouseup', handleMouseUp));

    highlightBtn?.addEventListener('click', () => {
      const selection = window.getSelection();
      const text = selection.toString().trim();

      if (text.length > 0) {
        const range = selection.getRangeAt(0);
        const container = range.commonAncestorContainer;
        const context = container.textContent || '';

        this.addHighlight(text, context);
        selection.removeAllRanges();
        highlightBtn.classList.add('hidden');
      }
    });
  },

  loadHighlights() {
    const stored = localStorage.getItem(`highlights-${this.slug}`);
    this.highlights = stored ? JSON.parse(stored) : [];
    this.updateHighlightsCount();
    this.renderHighlightsSidebar();
    this.applyHighlightsToContent();
  },

  saveHighlights() {
    localStorage.setItem(`highlights-${this.slug}`, JSON.stringify(this.highlights));
    this.updateHighlightsCount();
  },

  updateHighlightsCount() {
    const countEl = document.getElementById('highlights-count');
    if (countEl) {
      countEl.textContent = this.highlights.length > 0 ? this.highlights.length : '';
    }
  },

  addHighlight(text, context) {
    const highlight = {
      id: Date.now().toString(36),
      text: text.trim(),
      context: context.trim().slice(0, 100),
      createdAt: new Date().toISOString()
    };
    this.highlights.push(highlight);
    this.saveHighlights();
    this.renderHighlightsSidebar();
    this.applyHighlightsToContent();
  },

  removeHighlight(id) {
    this.highlights = this.highlights.filter(h => h.id !== id);
    this.saveHighlights();
    this.renderHighlightsSidebar();
    this.applyHighlightsToContent();
  },

  renderHighlightsSidebar() {
    const list = document.getElementById('highlights-list');
    if (!list) return;

    if (this.highlights.length === 0) {
      list.innerHTML = '<div class="no-highlights">No highlights yet. Select text to highlight.</div>';
      return;
    }

    list.innerHTML = this.highlights.map(h => `
      <div class="highlight-item" data-id="${h.id}">
        <div class="highlight-text">${this.escapeHtml(h.text)}</div>
        <button class="remove-highlight" data-id="${h.id}" aria-label="Remove highlight">&times;</button>
      </div>
    `).join('');

    list.querySelectorAll('.remove-highlight').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.removeHighlight(btn.dataset.id);
      });
    });

    list.querySelectorAll('.highlight-item').forEach(item => {
      item.addEventListener('click', () => {
        const text = this.highlights.find(h => h.id === item.dataset.id)?.text;
        if (text) this.scrollToHighlight(text);
      });
    });
  },

  scrollToHighlight(text) {
    const contentEl = document.getElementById('article-content');
    if (!contentEl) return;

    const marks = contentEl.querySelectorAll('mark.user-highlight');
    for (const mark of marks) {
      if (mark.textContent === text) {
        mark.scrollIntoView({ behavior: 'smooth', block: 'center' });
        mark.classList.add('highlight-flash');
        setTimeout(() => mark.classList.remove('highlight-flash'), 1500);
        break;
      }
    }
  },

  applyHighlightsToContent() {
    if (!this.article) return;

    const contentEl = document.getElementById('article-content');
    if (!contentEl) return;

    const content = this.stripEmbeddedToc(this.article.content);
    let html = this.markdownToHtml(content);

    this.highlights.forEach(h => {
      const escapedText = h.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`(${escapedText})`, 'gi');
      html = html.replace(regex, '<mark class="user-highlight">$1</mark>');
    });

    contentEl.innerHTML = html;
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

window.ReaderView = ReaderView;
