// Highlights View - All highlights across articles
// Extracted from highlights.html for SPA architecture

const HighlightsView = {
  allHighlights: [],
  articles: [],
  searchQuery: '',
  listeners: [],

  getHTML() {
    return `
      <header class="highlights-page-header">
        <h1>Highlights</h1>
        <div class="highlights-actions">
          <input type="search" id="search-input" placeholder="Search highlights...">
          <button id="export-btn" class="export-btn" title="Export as Markdown">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/>
              <polyline points="7 10 12 15 17 10"/>
              <line x1="12" y1="15" x2="12" y2="3"/>
            </svg>
            Export
          </button>
        </div>
      </header>

      <div id="highlights-container" class="highlights-page-list">
        <div class="highlights-loading">Loading highlights...</div>
      </div>
    `;
  },

  async init() {
    await this.loadHighlights();
    this.render();
    this.setupEventListeners();
  },

  cleanup() {
    this.listeners.forEach(unsub => unsub());
    this.listeners = [];
    this.searchQuery = '';
  },

  async loadHighlights() {
    // Get all articles first
    const res = await fetch('/api/articles');
    this.articles = await res.json();

    // Create article lookup
    const articleMap = new Map();
    this.articles.forEach(a => articleMap.set(a.slug, a));

    // Collect highlights from localStorage
    this.allHighlights = [];

    for (const article of this.articles) {
      const stored = localStorage.getItem(`highlights-${article.slug}`);
      if (stored) {
        const highlights = JSON.parse(stored);
        highlights.forEach(h => {
          this.allHighlights.push({
            ...h,
            articleTitle: article.title,
            articleSlug: article.slug,
            articleUrl: article.url
          });
        });
      }
    }

    // Sort by date, newest first
    this.allHighlights.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  },

  render() {
    const container = document.getElementById('highlights-container');
    if (!container) return;

    let filtered = this.allHighlights;

    // Apply search
    if (this.searchQuery) {
      const q = this.searchQuery.toLowerCase();
      filtered = filtered.filter(h =>
        h.text.toLowerCase().includes(q) ||
        h.articleTitle.toLowerCase().includes(q)
      );
    }

    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="highlights-empty">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2z"/>
          </svg>
          <p>${this.searchQuery ? 'No highlights match your search' : 'No highlights yet'}</p>
          <span>${this.searchQuery ? 'Try a different search term' : 'Select text while reading to create highlights'}</span>
        </div>
      `;
      return;
    }

    // Group by article
    const byArticle = new Map();
    filtered.forEach(h => {
      if (!byArticle.has(h.articleSlug)) {
        byArticle.set(h.articleSlug, {
          title: h.articleTitle,
          slug: h.articleSlug,
          url: h.articleUrl,
          highlights: []
        });
      }
      byArticle.get(h.articleSlug).highlights.push(h);
    });

    container.innerHTML = Array.from(byArticle.values()).map(article => {
      const domain = new URL(article.url).hostname.replace('www.', '');

      return `
        <div class="highlight-article-group">
          <div class="highlight-article-header">
            <a href="/reader.html?slug=${article.slug}" class="highlight-article-title">${this.escapeHtml(article.title)}</a>
            <span class="highlight-article-source">${domain}</span>
          </div>
          <div class="highlight-items">
            ${article.highlights.map(h => `
              <a href="/reader.html?slug=${article.slug}#highlight-${h.id}" class="highlight-page-item">
                <blockquote class="highlight-quote">${this.escapeHtml(h.text)}</blockquote>
                <div class="highlight-meta">
                  <span class="highlight-date">${this.formatDate(h.createdAt)}</span>
                </div>
              </a>
            `).join('')}
          </div>
        </div>
      `;
    }).join('');
  },

  setupEventListeners() {
    const searchInput = document.getElementById('search-input');
    searchInput?.addEventListener('input', (e) => {
      this.searchQuery = e.target.value;
      this.render();
    });

    const exportBtn = document.getElementById('export-btn');
    exportBtn?.addEventListener('click', () => this.exportAsMarkdown());
  },

  exportAsMarkdown() {
    if (this.allHighlights.length === 0) {
      alert('No highlights to export');
      return;
    }

    // Group by article
    const byArticle = new Map();
    this.allHighlights.forEach(h => {
      if (!byArticle.has(h.articleSlug)) {
        byArticle.set(h.articleSlug, {
          title: h.articleTitle,
          url: h.articleUrl,
          highlights: []
        });
      }
      byArticle.get(h.articleSlug).highlights.push(h);
    });

    // Generate markdown
    let markdown = '# Highlights from ReadPlay\n\n';
    markdown += `Exported on ${new Date().toLocaleDateString()}\n\n---\n\n`;

    for (const [slug, article] of byArticle) {
      markdown += `## ${article.title}\n\n`;
      markdown += `Source: [${article.url}](${article.url})\n\n`;

      article.highlights.forEach(h => {
        markdown += `> ${h.text}\n\n`;
        markdown += `*Highlighted on ${this.formatDate(h.createdAt)}*\n\n`;
      });

      markdown += '---\n\n';
    }

    // Download
    const blob = new Blob([markdown], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `readplay-highlights-${new Date().toISOString().split('T')[0]}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  },

  formatDate(dateStr) {
    const date = new Date(dateStr);
    const now = new Date();
    const diff = now - date;
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));

    if (days === 0) return 'Today';
    if (days === 1) return 'Yesterday';
    if (days < 7) return `${days} days ago`;

    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined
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

window.HighlightsView = HighlightsView;
