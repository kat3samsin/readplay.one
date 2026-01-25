// Get article slug from URL
const params = new URLSearchParams(window.location.search);
const slug = params.get('slug');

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
const titleEl = document.getElementById('article-title');
const authorEl = document.getElementById('article-author');
const dateEl = document.getElementById('article-date');
const urlEl = document.getElementById('article-url');
const statsEl = document.getElementById('article-stats');
const contentEl = document.getElementById('article-content');
const progressEl = document.getElementById('progress');
const moveFolder = document.getElementById('move-folder');
const markReadBtn = document.getElementById('mark-read-btn');
const epubBtn = document.getElementById('epub-btn');
const kindleBtn = document.getElementById('kindle-btn');
const deleteBtn = document.getElementById('delete-btn');

let article = null;

// Reading progress tracking state
let readingProgress = {
  currentIndex: 0,
  totalElements: 0,
  percentage: 0
};

// Debounced progress save state
let lastSavedElementIndex = -1;
let progressSaveInterval = null;
const PROGRESS_SAVE_INTERVAL_MS = 15000; // 15 seconds

// Finished prompt state
let finishedPromptShown = false;
let finishedPromptDismissed = false;

// Initialize
async function init() {
  if (!slug) {
    window.location.href = '/';
    return;
  }

  await loadArticle();
  await loadFolders();
  setupEventListeners();
  setupThemePicker();
  setupReadingOptions();
  setupHighlighter();
  setupFinishedPrompt();
}

// API calls
async function loadArticle() {
  const res = await fetch(`/api/articles/${slug}`);
  if (!res.ok) {
    window.location.href = '/';
    return;
  }

  article = await res.json();
  renderArticle();
}

async function loadFolders() {
  const res = await fetch('/api/folders');
  const folders = await res.json();

  moveFolder.innerHTML = `
    <option value="">Move to...</option>
    ${folders.map(f => `
      <option value="${f}" ${article.folder === f ? 'selected' : ''}>${getFolderDisplayName(f)}</option>
    `).join('')}
  `;
}

async function updateArticle(updates) {
  await fetch(`/api/articles/${slug}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates)
  });
}

// Rendering
function renderArticle() {
  document.title = article.title;
  titleEl.textContent = article.title;
  authorEl.textContent = article.author || '';

  // Format published date (fallback to saved date)
  const displayDate = article.published || article.saved;
  if (displayDate) {
    const date = new Date(displayDate);
    dateEl.textContent = date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  }

  urlEl.href = article.url;
  urlEl.textContent = new URL(article.url).hostname.replace('www.', '');

  const readTime = Math.ceil(article.word_count / 200);
  statsEl.textContent = `${article.word_count.toLocaleString()} words / ${readTime} min`;

  // Strip embedded TOC from content and convert to HTML
  const cleanContent = stripEmbeddedToc(article.content);
  contentEl.innerHTML = markdownToHtml(cleanContent);

  // Index content elements for stable position tracking
  indexContentElements();

  // Restore scroll position if article has saved progress
  restoreScrollPosition();

  // Set up reading progress tracking
  setupReadingProgressObserver();

  // Start debounced progress saving (every 15s if changed)
  startProgressSaveInterval();

  // Generate TOC from actual headings in the rendered content
  generateTocFromHeadings();

  // Update read button and delete button visibility
  markReadBtn.textContent = article.read ? 'Mark Unread' : 'Mark Read';

  // Show delete button only in "read" folder
  if (article.folder === 'read') {
    deleteBtn.classList.remove('hidden');
  } else {
    deleteBtn.classList.add('hidden');
  }

  // Apply saved font preferences
  applyFontPreferences();
}

// Index content elements for stable position tracking
// Assigns data-index="0", data-index="1", etc. to each paragraph, heading, list element, and blockquote
function indexContentElements() {
  const elements = contentEl.querySelectorAll('p, h1, h2, h3, h4, h5, h6, li, blockquote');
  elements.forEach((el, index) => {
    el.setAttribute('data-index', index.toString());
  });

  // Update total elements count for progress tracking
  readingProgress.totalElements = elements.length;
}

// Restore scroll position from saved reading progress
function restoreScrollPosition() {
  // Check if article has saved progress with elementIndex
  if (!article?.progress?.elementIndex) {
    return;
  }

  const elementIndex = article.progress.elementIndex;

  // Find the element with this data-index
  const targetElement = contentEl.querySelector(`[data-index="${elementIndex}"]`);
  if (!targetElement) {
    return;
  }

  // Initialize the reading progress state to match saved position
  readingProgress.currentIndex = elementIndex;
  lastSavedElementIndex = elementIndex;

  // Scroll to the element with smooth scrolling
  // Use requestAnimationFrame to ensure DOM is fully rendered
  requestAnimationFrame(() => {
    targetElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

// Reading progress observer
let readingProgressObserver = null;

// Set up Intersection Observer to track which element is at the top of the viewport
function setupReadingProgressObserver() {
  // Clean up any existing observer
  if (readingProgressObserver) {
    readingProgressObserver.disconnect();
  }

  const elements = contentEl.querySelectorAll('[data-index]');
  if (elements.length === 0) return;

  // Track which elements are currently visible
  const visibleElements = new Map();

  // Create observer with threshold at the top portion of the viewport
  // rootMargin: negative bottom margin means we only care about elements in the top part
  readingProgressObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        const index = parseInt(entry.target.getAttribute('data-index'), 10);

        if (entry.isIntersecting) {
          // Store the element with its bounding rect top position
          visibleElements.set(index, entry.boundingClientRect.top);
        } else {
          visibleElements.delete(index);
        }
      });

      // Find the topmost visible element (smallest index among visible, or closest to top)
      if (visibleElements.size > 0) {
        // Get the element closest to the top of the viewport (smallest positive top, or largest negative)
        let topmostIndex = -1;
        let closestToTop = Infinity;

        visibleElements.forEach((top, index) => {
          // We want the element that's closest to the top of the reading area
          // Prefer elements that are at or just below the top (small positive values)
          // but also consider elements that are slightly above (small negative values)
          const distanceFromTop = Math.abs(top);
          if (distanceFromTop < closestToTop || (distanceFromTop === closestToTop && index < topmostIndex)) {
            closestToTop = distanceFromTop;
            topmostIndex = index;
          }
        });

        if (topmostIndex >= 0) {
          updateReadingProgress(topmostIndex);
        }
      }
    },
    {
      // -70% bottom margin means only the top 30% of the viewport triggers intersection.
      // This focuses reading position detection on where users typically read (top of screen).
      rootMargin: '0px 0px -70% 0px',
      threshold: [0, 0.1, 0.5, 1]
    }
  );

  // Observe all indexed elements
  elements.forEach((el) => {
    readingProgressObserver.observe(el);
  });
}

// Update reading progress state
function updateReadingProgress(currentIndex) {
  readingProgress.currentIndex = currentIndex;
  readingProgress.percentage = readingProgress.totalElements > 0
    ? Math.round(((currentIndex + 1) / readingProgress.totalElements) * 100)
    : 0;

  // Clamp percentage to 0-100
  readingProgress.percentage = Math.max(0, Math.min(100, readingProgress.percentage));
}

// Get current reading progress (for use by other tasks/modules)
function getReadingProgress() {
  return { ...readingProgress };
}

// Expose reading progress for later tasks
window.getReadingProgress = getReadingProgress;

// Save reading progress to server (debounced)
async function saveReadingProgress() {
  const currentIndex = readingProgress.currentIndex;

  // Only save if element index has changed since last save
  if (currentIndex === lastSavedElementIndex) {
    return;
  }

  // Don't save if no progress yet (still at start)
  if (currentIndex === 0 && lastSavedElementIndex === -1) {
    // Check if user has actually scrolled (not just page load)
    if (window.scrollY < 100) {
      return;
    }
  }

  try {
    await updateArticle({
      progress: {
        elementIndex: currentIndex,
        percent: readingProgress.percentage,
        ttsIndex: ttsSavedIndex // Separate TTS position tracking (independent of scroll)
      }
    });
    lastSavedElementIndex = currentIndex;
  } catch (err) {
    console.error('Failed to save reading progress:', err);
  }
}

// Start the progress save interval
function startProgressSaveInterval() {
  // Clear any existing interval
  if (progressSaveInterval) {
    clearInterval(progressSaveInterval);
  }

  // Save progress every 15 seconds if changed
  progressSaveInterval = setInterval(saveReadingProgress, PROGRESS_SAVE_INTERVAL_MS);
}

// Stop the progress save interval and do a final save
function stopProgressSaveInterval() {
  if (progressSaveInterval) {
    clearInterval(progressSaveInterval);
    progressSaveInterval = null;
  }
  // Final save when stopping
  saveReadingProgress();
}

// Strip embedded TOC from markdown content
function stripEmbeddedToc(md) {
  const lines = md.split('\n');
  const contentLines = [];
  let inTocBlock = false;
  let consecutiveTocLines = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    // TOC line pattern: starts with - and contains [text](#anchor)
    const isTocLine = /^-\s*\[.+?\]\(#.+?\)$/.test(line);

    if (isTocLine) {
      consecutiveTocLines++;
      inTocBlock = consecutiveTocLines >= 2; // Need at least 2 consecutive TOC lines
      if (inTocBlock) continue; // Skip this line
    } else if (line === '' && inTocBlock) {
      // Empty line in TOC block, skip
      continue;
    } else {
      // Not a TOC line
      if (consecutiveTocLines === 1) {
        // Single TOC-like line, keep it (probably not a TOC)
        contentLines.push(lines[i - 1]);
      }
      consecutiveTocLines = 0;
      inTocBlock = false;
      contentLines.push(lines[i]);
    }
  }

  return contentLines.join('\n');
}

// Generate TOC from headings in rendered content
function generateTocFromHeadings() {
  const sidebar = document.getElementById('toc-sidebar');
  const nav = document.getElementById('toc-nav');
  const layout = document.querySelector('.reader-layout');

  if (!sidebar || !nav) return;

  // Find all headings in the article content
  const headings = contentEl.querySelectorAll('h1, h2, h3, h4');

  if (headings.length < 2) {
    // Not enough headings to warrant a TOC
    sidebar.classList.add('hidden');
    return;
  }

  const tocItems = [];

  headings.forEach((heading, index) => {
    const text = heading.textContent.trim();
    if (!text) return;

    // Generate or use existing ID
    let id = heading.id;
    if (!id) {
      id = text
        .toLowerCase()
        .replace(/[^\w\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/^-+|-+$/g, '');
      // Ensure unique ID
      if (document.getElementById(id)) {
        id = `${id}-${index}`;
      }
      heading.id = id;
    }

    const level = parseInt(heading.tagName.charAt(1));
    tocItems.push({ text, id, level });
  });

  // Render TOC with play buttons
  nav.innerHTML = tocItems.map(item => {
    const className = item.level >= 3 ? `toc-h${item.level}` : '';
    return `<div class="toc-item">
      <a href="#${item.id}" class="${className}">${item.text}</a>
      <button class="toc-play-btn" data-heading="${item.id}" title="Play from here" aria-label="Play from ${item.text}">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21"/></svg>
      </button>
    </div>`;
  }).join('');

  // Add click handlers for play buttons
  nav.querySelectorAll('.toc-play-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const headingId = btn.dataset.heading;
      if (headingId) {
        // Activate this TOC item
        nav.querySelectorAll('a').forEach(link => {
          link.classList.toggle('active', link.getAttribute('href') === `#${headingId}`);
        });
        // Start TTS from this heading
        if (window.startTTSFromHeading) {
          window.startTTSFromHeading(headingId);
        }
      }
    });
  });

  sidebar.classList.remove('hidden');
  layout?.classList.add('has-toc');

  // Highlight current section on scroll
  setupTocHighlight();
}

// Highlight active TOC item based on scroll position
function setupTocHighlight() {
  const tocLinks = document.querySelectorAll('.toc-nav a');
  const headings = [];
  let clickedId = null;
  let clickTimeout = null;

  tocLinks.forEach(link => {
    const id = link.getAttribute('href').slice(1);
    const heading = document.getElementById(id);
    if (heading) headings.push({ id, el: heading });
  });

  function setActive(id) {
    tocLinks.forEach(link => {
      const isActive = link.getAttribute('href') === `#${id}`;
      link.classList.toggle('active', isActive);
    });
  }

  function updateHighlight() {
    if (headings.length === 0) return;

    // If we just clicked a link, keep that one active
    if (clickedId) {
      setActive(clickedId);
      return;
    }

    // If TTS is playing, don't auto-update (TTS scrolls the page)
    if (ttsPlaying) return;

    // Find the current section based on scroll position
    let current = headings[0].id; // Default to first

    for (let i = headings.length - 1; i >= 0; i--) {
      const rect = headings[i].el.getBoundingClientRect();
      // If this heading is at or above 120px from top, we're in this section
      if (rect.top <= 120) {
        current = headings[i].id;
        break;
      }
    }

    setActive(current);
  }

  // Handle TOC link clicks - immediately highlight clicked item
  tocLinks.forEach(link => {
    link.addEventListener('click', (e) => {
      const id = link.getAttribute('href').slice(1);
      clickedId = id;
      setActive(id);

      // Clear the click lock after scroll animation completes and target is in view
      clearTimeout(clickTimeout);
      clickTimeout = setTimeout(() => {
        // Only release if target heading is actually visible at top
        const targetHeading = document.getElementById(clickedId);
        if (targetHeading) {
          const rect = targetHeading.getBoundingClientRect();
          if (rect.top >= 0 && rect.top <= 200) {
            clickedId = null;
          } else {
            // Still scrolling, wait more
            clickTimeout = setTimeout(() => { clickedId = null; }, 500);
          }
        } else {
          clickedId = null;
        }
      }, 800);
    });
  });

  window.addEventListener('scroll', updateHighlight);
  updateHighlight();
}

// Font preferences
function applyFontPreferences() {
  const savedSize = localStorage.getItem('reader-font-size') || 'medium';
  const savedFamily = localStorage.getItem('reader-font-family') || 'mono';
  const savedWidth = localStorage.getItem('reader-width') || 'medium';
  const savedSpacing = localStorage.getItem('reader-spacing') || 'medium';

  setFontSize(savedSize);
  setFontFamily(savedFamily);
  setWidth(savedWidth);
  setSpacing(savedSpacing);
}

function setFontSize(size) {
  const sizes = ['small', 'medium', 'large', 'xlarge'];
  const labels = ['S', 'M', 'L', 'XL'];
  const index = sizes.indexOf(size);

  contentEl.classList.remove(...sizes.map(s => `font-size-${s}`));
  contentEl.classList.add(`font-size-${size}`);

  const label = document.getElementById('font-size-label');
  if (label) label.textContent = labels[index] || 'M';

  localStorage.setItem('reader-font-size', size);
}

function setFontFamily(family) {
  contentEl.classList.remove('font-mono', 'font-serif', 'font-sans');
  contentEl.classList.add(`font-${family}`);

  // Update font picker buttons
  const picker = document.getElementById('font-family-picker');
  if (picker) {
    picker.querySelectorAll('.font-family-option').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.font === family);
    });
  }

  localStorage.setItem('reader-font-family', family);
}

function setWidth(width) {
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
}

function setSpacing(spacing) {
  const spacings = ['compact', 'medium', 'relaxed', 'loose'];
  const labels = ['S', 'M', 'L', 'XL'];
  const index = spacings.indexOf(spacing);

  contentEl.classList.remove(...spacings.map(s => `spacing-${s}`));
  contentEl.classList.add(`spacing-${spacing}`);

  const label = document.getElementById('spacing-label');
  if (label) label.textContent = labels[index] || 'M';

  localStorage.setItem('reader-spacing', spacing);
}

function markdownToHtml(md) {
  // Clean up escaped characters from Turndown
  let cleaned = md
    .replace(/\\([.!#()\[\]\\])/g, '$1')  // Remove backslash escapes
    .replace(/\\_/g, '_');                  // Fix escaped underscores

  // Fix P2 code blocks: remove standalone line numbers and merge inline code
  // Pattern: paragraphs that are just numbers followed by inline code lines
  cleaned = cleaned
    // Remove standalone line numbers (paragraphs that are just a number)
    .replace(/\n\n(\d+)\n\n(?=\d+\n\n|`)/g, '\n')
    .replace(/^(\d+)\n\n/gm, '');

  // Merge consecutive inline code snippets into code blocks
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

  // Use marked library for proper markdown parsing
  if (typeof marked !== 'undefined') {
    marked.setOptions({
      breaks: true,
      gfm: true
    });

    let html = marked.parse(cleaned);

    // Add IDs to headings for TOC navigation
    html = html.replace(/<h([1-6])>(.+?)<\/h\1>/g, (match, level, text) => {
      const slug = text
        .replace(/<[^>]+>/g, '') // Remove HTML tags
        .toLowerCase()
        .replace(/[^\w\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/^-+|-+$/g, '');
      return `<h${level} id="${slug}">${text}</h${level}>`;
    });

    return html;
  }

  // Fallback to basic conversion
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
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Event listeners
function setupEventListeners() {
  // Progress bar
  window.addEventListener('scroll', updateProgress);

  // Font size controls
  const fontSizeDecrease = document.getElementById('font-size-decrease');
  const fontSizeIncrease = document.getElementById('font-size-increase');
  const sizes = ['small', 'medium', 'large', 'xlarge'];

  fontSizeDecrease?.addEventListener('click', () => {
    const current = localStorage.getItem('reader-font-size') || 'medium';
    const index = sizes.indexOf(current);
    if (index > 0) setFontSize(sizes[index - 1]);
  });

  fontSizeIncrease?.addEventListener('click', () => {
    const current = localStorage.getItem('reader-font-size') || 'medium';
    const index = sizes.indexOf(current);
    if (index < sizes.length - 1) setFontSize(sizes[index + 1]);
  });

  // Font family picker buttons
  const fontFamilyPicker = document.getElementById('font-family-picker');
  fontFamilyPicker?.querySelectorAll('.font-family-option').forEach(btn => {
    btn.addEventListener('click', () => {
      setFontFamily(btn.dataset.font);
    });
  });

  // Width controls
  const widthDecrease = document.getElementById('width-decrease');
  const widthIncrease = document.getElementById('width-increase');
  const widths = ['narrow', 'medium', 'wide', 'full'];

  widthDecrease?.addEventListener('click', () => {
    const current = localStorage.getItem('reader-width') || 'medium';
    const index = widths.indexOf(current);
    if (index > 0) setWidth(widths[index - 1]);
  });

  widthIncrease?.addEventListener('click', () => {
    const current = localStorage.getItem('reader-width') || 'medium';
    const index = widths.indexOf(current);
    if (index < widths.length - 1) setWidth(widths[index + 1]);
  });

  // Spacing controls
  const spacingDecrease = document.getElementById('spacing-decrease');
  const spacingIncrease = document.getElementById('spacing-increase');
  const spacings = ['compact', 'medium', 'relaxed', 'loose'];

  spacingDecrease?.addEventListener('click', () => {
    const current = localStorage.getItem('reader-spacing') || 'medium';
    const index = spacings.indexOf(current);
    if (index > 0) setSpacing(spacings[index - 1]);
  });

  spacingIncrease?.addEventListener('click', () => {
    const current = localStorage.getItem('reader-spacing') || 'medium';
    const index = spacings.indexOf(current);
    if (index < spacings.length - 1) setSpacing(spacings[index + 1]);
  });

  // TTS controls
  setupTTS();

  // Move folder
  moveFolder.addEventListener('change', async (e) => {
    if (e.target.value) {
      await updateArticle({ folder: e.target.value });
      article.folder = e.target.value;
    }
  });

  // Mark read - also moves to "read" folder
  markReadBtn.addEventListener('click', async () => {
    const newRead = !article.read;
    const updates = { read: newRead };

    // If marking as read, move to "read" folder
    if (newRead && article.folder !== 'read') {
      updates.folder = 'read';
    }

    await updateArticle(updates);
    article.read = newRead;
    if (updates.folder) {
      article.folder = updates.folder;
      // Show delete button now that we're in read folder
      deleteBtn.classList.remove('hidden');
    }
    markReadBtn.textContent = article.read ? 'Mark Unread' : 'Mark Read';
    markReadBtn.classList.remove('highlight-action');
  });

  // EPUB download
  epubBtn.addEventListener('click', () => {
    window.location.href = `/api/articles/${slug}/epub`;
  });

  // Send to Kindle
  kindleBtn.addEventListener('click', async () => {
    kindleBtn.disabled = true;
    kindleBtn.textContent = 'Sending...';

    try {
      const res = await fetch(`/api/articles/${slug}/kindle`, { method: 'POST' });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error);
      }
      alert('Sent to Kindle!');
    } catch (err) {
      alert('Error: ' + err.message);
    } finally {
      kindleBtn.disabled = false;
      kindleBtn.textContent = 'Kindle';
    }
  });

  // Delete
  deleteBtn.addEventListener('click', async () => {
    if (confirm('Delete this article?')) {
      await fetch(`/api/articles/${slug}`, { method: 'DELETE' });
      window.location.href = '/';
    }
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      window.location.href = '/';
    }
  });

  // Stop TTS and save progress when navigating away
  window.addEventListener('beforeunload', () => {
    if (ttsPlaying) {
      speechSynthesis.cancel();
    }
    // Final save of reading progress
    stopProgressSaveInterval();
  });

  // Save progress when tab becomes hidden (user switches tabs or minimizes)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      // Save progress immediately when tab becomes hidden
      saveReadingProgress();
    }
  });

  // Note: TTS continues when switching tabs, only stops on navigation away
}

// Progress tracking
function updateProgress() {
  const scrollTop = window.scrollY;
  const docHeight = document.documentElement.scrollHeight - window.innerHeight;
  const progress = (scrollTop / docHeight) * 100;
  progressEl.style.width = `${Math.min(100, Math.max(0, progress))}%`;

  // Highlight Mark Read button when user reaches bottom (95%+)
  if (progress >= 95 && !article.read) {
    markReadBtn.classList.add('highlight-action');
  }

  // Check if article is finished (scroll to bottom)
  checkArticleFinished('scroll');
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

// Reading Options Popover (Text)
function setupReadingOptions() {
  const textToggle = document.getElementById('text-options-toggle');
  const textMenu = document.getElementById('text-options-menu');

  function closeMenu() {
    textMenu?.classList.add('hidden');
  }

  textToggle?.addEventListener('click', (e) => {
    e.stopPropagation();
    textMenu?.classList.toggle('hidden');
  });

  // Prevent clicks inside menu from closing it
  textMenu?.addEventListener('click', (e) => {
    e.stopPropagation();
  });

  document.addEventListener('click', closeMenu);
}

// TTS (Text-to-Speech)
let ttsPlaying = false;
let ttsPaused = false;
let ttsSentences = [];
let ttsCurrentIndex = 0;
let ttsUtterance = null;
let ttsSavedIndex = 0; // Separate index for saving TTS position (independent of scroll)

function setupTTS() {
  const audioPlay = document.getElementById('audio-play');
  const audioPause = document.getElementById('audio-pause');
  const audioStop = document.getElementById('audio-stop');
  const audioVoice = document.getElementById('audio-voice');
  const audioSlower = document.getElementById('audio-slower');
  const audioFaster = document.getElementById('audio-faster');
  const audioSpeedLabel = document.getElementById('audio-speed-label');
  const audioStatus = document.getElementById('audio-status');

  // Check TTS support
  if (!('speechSynthesis' in window)) {
    document.getElementById('audio-player-bar')?.classList.add('hidden');
    return;
  }

  // Preferred browser voices (natural-sounding, including premium/enhanced)
  const PREFERRED_BROWSER_VOICES = [
    // Premium/Enhanced voices (highest quality) - match by suffix
    'Premium',
    'Enhanced',
    // Explicit premium voice names
    'Ava',
    'Zoe',
    'Allison',
    'Susan',
    // Standard high-quality voices
    'Samantha',           // macOS US female
    'Daniel',             // macOS UK male
    'Karen',              // macOS AU female
    'Moira',              // macOS IE female
    'Tessa',              // macOS ZA female
    'Microsoft Zira',     // Windows US female
    'Microsoft David',    // Windows US male
    'Google US English',  // Chrome
    'Google UK English',  // Chrome
  ];

  function loadBrowserVoices() {
    if (!('speechSynthesis' in window)) return;

    const voices = speechSynthesis.getVoices();
    const englishVoices = voices.filter(v => v.lang.startsWith('en'));

    // Filter to preferred voices only, maintaining original index for playback
    const preferredVoices = englishVoices
      .map((v, originalIndex) => ({ voice: v, originalIndex }))
      .filter(({ voice }) =>
        PREFERRED_BROWSER_VOICES.some(pref => voice.name.includes(pref))
      );

    // Fallback to all English voices if no preferred ones found
    const voicesToShow = preferredVoices.length > 0 ? preferredVoices :
      englishVoices.map((v, i) => ({ voice: v, originalIndex: i }));

    const optionsHtml = '<option value="">Select voice...</option>' +
      voicesToShow.map(({ voice, originalIndex }) => {
        const label = voice.name
          .replace('Microsoft ', '')
          .replace(' Online (Natural)', '');
        // Keep (Premium) and (Enhanced) labels visible
        return `<option value="${originalIndex}">${label}</option>`;
      }).join('');

    if (audioVoice) audioVoice.innerHTML = optionsHtml;

    // Restore saved voice or default to first preferred
    const savedVoice = localStorage.getItem('tts-voice');
    if (savedVoice && audioVoice) {
      audioVoice.value = savedVoice;
    } else if (voicesToShow.length > 0 && audioVoice) {
      audioVoice.value = voicesToShow[0].originalIndex;
    }
  }

  // Initial voice load
  loadBrowserVoices();
  speechSynthesis.onvoiceschanged = loadBrowserVoices;

  // Rate controls
  const audioSpeedSlider = document.getElementById('audio-speed-slider');
  let currentRate = parseFloat(localStorage.getItem('tts-rate')) || 1;
  // Clamp to valid range
  currentRate = Math.max(0.5, Math.min(2, currentRate));

  function updateRateDisplay() {
    if (audioSpeedLabel) audioSpeedLabel.textContent = currentRate + 'x';
    if (audioSpeedSlider) audioSpeedSlider.value = currentRate.toString();
    localStorage.setItem('tts-rate', currentRate.toString());
  }

  function setRate(rate) {
    currentRate = Math.round(rate * 10) / 10; // Round to nearest 0.1
    currentRate = Math.max(0.5, Math.min(2, currentRate));
    updateRateDisplay();

    // If currently playing, restart with new rate
    if (ttsPlaying && !ttsPaused) {
      speechSynthesis.cancel();
      startTTS();
      updatePlayerState('playing');
    }
  }

  updateRateDisplay();
  audioSlower?.addEventListener('click', () => setRate(currentRate - 0.25));
  audioFaster?.addEventListener('click', () => setRate(currentRate + 0.25));
  audioSpeedSlider?.addEventListener('input', (e) => setRate(parseFloat(e.target.value)));

  // Voice selection
  audioVoice?.addEventListener('change', (e) => {
    localStorage.setItem('tts-voice', e.target.value);
  });

  // Update player state
  function updatePlayerState(state) {
    if (state === 'playing') {
      audioPlay?.classList.add('hidden');
      audioPause?.classList.remove('hidden');
      if (audioStatus) audioStatus.textContent = 'Playing...';
    } else if (state === 'paused') {
      audioPause?.classList.add('hidden');
      audioPlay?.classList.remove('hidden');
      if (audioStatus) audioStatus.textContent = 'Paused';
    } else {
      audioPlay?.classList.remove('hidden');
      audioPause?.classList.add('hidden');
      if (audioStatus) audioStatus.textContent = 'Ready';
    }
  }

  // Make updatePlayerState available globally
  window.updatePlayerState = updatePlayerState;

  // Play handler
  function handlePlay() {
    if (ttsPaused) {
      speechSynthesis.resume();
      ttsPaused = false;
      updatePlayerState('playing');
    } else {
      // Start from saved TTS position if available
      const savedIndex = getSavedTtsIndex();
      startTTS(savedIndex);
      updatePlayerState('playing');
    }
  }

  // Pause handler
  function handlePause() {
    speechSynthesis.pause();
    ttsPaused = true;
    // Save TTS position when pausing
    ttsSavedIndex = ttsCurrentIndex;
    // Trigger immediate save of progress
    saveReadingProgress();
    updatePlayerState('paused');
  }

  // Stop handler
  function handleStop() {
    // Save TTS position before stopping
    ttsSavedIndex = ttsCurrentIndex;
    // Trigger immediate save of progress
    saveReadingProgress();
    stopTTS();
    updatePlayerState('stopped');
  }

  audioPlay?.addEventListener('click', handlePlay);
  audioPause?.addEventListener('click', handlePause);
  audioStop?.addEventListener('click', handleStop);
}

function startTTS(fromIndex = 0) {
  prepareSentences();

  if (ttsSentences.length === 0) {
    stopTTS();
    return;
  }

  ttsPlaying = true;
  ttsPaused = false;
  ttsCurrentIndex = Math.max(0, Math.min(fromIndex, ttsSentences.length - 1));
  ttsSavedIndex = ttsCurrentIndex; // Initialize saved index to match current
  speakNextSentence();
}

// Get saved TTS index from article progress (if available)
function getSavedTtsIndex() {
  if (article?.progress?.ttsIndex !== undefined && article.progress.ttsIndex > 0) {
    return article.progress.ttsIndex;
  }
  return 0;
}

// Start TTS from a specific heading (used by TOC clicks)
function startTTSFromHeading(headingId) {
  // Stop any current playback
  stopTTS();

  // Prepare sentences first to get the mapping
  prepareSentences();

  const heading = document.getElementById(headingId);
  if (!heading) return;

  // Find the index of the first sentence in or after this heading
  let startIndex = 0;

  // Get all content elements in DOM order
  const allElements = contentEl.querySelectorAll('p, h1, h2, h3, h4, li, blockquote');
  const elementsArray = Array.from(allElements);
  const headingIndex = elementsArray.indexOf(heading);

  if (headingIndex !== -1) {
    // Find first sentence that belongs to an element at or after the heading
    for (let i = 0; i < ttsSentences.length; i++) {
      const sentenceElIndex = elementsArray.indexOf(ttsSentences[i].element);
      if (sentenceElIndex >= headingIndex) {
        startIndex = i;
        break;
      }
    }
  }

  // Start TTS from that index
  ttsPlaying = true;
  ttsPaused = false;
  ttsCurrentIndex = startIndex;
  ttsSavedIndex = startIndex; // Initialize saved index to match starting position

  speakNextSentence();
  window.updatePlayerState?.('playing');
}

// Expose for TOC click handler
window.startTTSFromHeading = startTTSFromHeading;

function prepareSentences() {
  ttsSentences = [];
  let wordIndex = 0;

  const elements = contentEl.querySelectorAll('p, h1, h2, h3, h4, li, blockquote');

  elements.forEach(el => {
    const text = el.textContent || '';
    const sentences = text.match(/[^.!?]*[.!?]+[\s]*/g) || [text];

    sentences.forEach((sentence) => {
      const trimmed = sentence.trim();
      if (trimmed.length > 0) {
        // Split into words, keeping track of positions
        const words = [];
        let charOffset = 0;
        trimmed.replace(/\S+/g, (word, offset) => {
          words.push({
            id: `tts-word-${wordIndex++}`,
            text: word,
            charOffset: offset
          });
          return word;
        });

        const spanId = `tts-sentence-${ttsSentences.length}`;
        ttsSentences.push({ id: spanId, text: trimmed, element: el, words });
      }
    });
  });

  // Wrap words in the DOM
  elements.forEach(el => {
    const text = el.textContent || '';
    const sentences = text.match(/[^.!?]*[.!?]+[\s]*/g) || [text];

    let newHtml = '';
    let remaining = text;

    sentences.forEach(sentence => {
      const trimmed = sentence.trim();
      if (trimmed.length > 0) {
        const sentenceData = ttsSentences.find(s => s.text === trimmed && s.element === el);
        if (sentenceData) {
          const idx = remaining.indexOf(trimmed);
          if (idx !== -1) {
            newHtml += remaining.substring(0, idx);
            // Wrap each word in a span
            let sentenceHtml = trimmed;
            // Process words in reverse to maintain positions
            [...sentenceData.words].reverse().forEach(word => {
              const before = sentenceHtml.substring(0, word.charOffset);
              const after = sentenceHtml.substring(word.charOffset + word.text.length);
              sentenceHtml = before + `<span class="tts-word" id="${word.id}">${word.text}</span>` + after;
            });
            newHtml += `<span class="tts-sentence" id="${sentenceData.id}">${sentenceHtml}</span>`;
            remaining = remaining.substring(idx + trimmed.length);
          }
        }
      }
    });
    newHtml += remaining;

    if (newHtml !== text && ttsSentences.some(s => s.element === el)) {
      el.innerHTML = newHtml;
    }
  });

  // Re-index elements after TTS wrapping modified the DOM
  indexContentElements();

  // Re-setup observer since DOM was modified
  setupReadingProgressObserver();
}

function speakNextSentence() {
  if (ttsCurrentIndex >= ttsSentences.length || !ttsPlaying) {
    // TTS finished naturally - reached the end of article
    const finishedNaturally = ttsCurrentIndex >= ttsSentences.length && ttsSentences.length > 0;
    stopTTS();
    if (finishedNaturally) {
      checkArticleFinished('tts');
    }
    return;
  }

  // Update saved index as we progress through sentences
  ttsSavedIndex = ttsCurrentIndex;

  const current = ttsSentences[ttsCurrentIndex];

  // Scroll sentence into view
  const sentenceEl = document.getElementById(current.id);
  if (sentenceEl) {
    sentenceEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  ttsUtterance = new SpeechSynthesisUtterance(current.text);

  const voiceSelect = document.getElementById('audio-voice');
  const voices = speechSynthesis.getVoices().filter(v => v.lang.startsWith('en'));
  const selectedIndex = parseInt(voiceSelect?.value);

  if (!isNaN(selectedIndex) && voices[selectedIndex]) {
    ttsUtterance.voice = voices[selectedIndex];
  } else {
    const preferred = voices.find(v =>
      v.name.includes('Samantha') ||
      v.name.includes('Karen') ||
      v.name.includes('Daniel')
    ) || voices[0];
    if (preferred) ttsUtterance.voice = preferred;
  }

  const savedRate = parseFloat(localStorage.getItem('tts-rate')) || 1.0;
  ttsUtterance.rate = savedRate;
  ttsUtterance.pitch = 1.0;

  // Word-by-word highlighting using boundary events
  ttsUtterance.onboundary = (event) => {
    if (event.name === 'word') {
      // Remove previous word highlight
      document.querySelectorAll('.tts-word.tts-speaking').forEach(el => {
        el.classList.remove('tts-speaking');
      });

      // Find the word at this character position
      const charIndex = event.charIndex;
      const word = current.words.find(w =>
        charIndex >= w.charOffset && charIndex < w.charOffset + w.text.length
      );

      if (word) {
        const wordEl = document.getElementById(word.id);
        if (wordEl) {
          wordEl.classList.add('tts-speaking');
        }
      }
    }
  };

  ttsUtterance.onend = () => {
    // Clear word highlight
    document.querySelectorAll('.tts-word.tts-speaking').forEach(el => {
      el.classList.remove('tts-speaking');
    });
    ttsCurrentIndex++;
    if (ttsPlaying && !ttsPaused) {
      speakNextSentence();
    }
  };
  ttsUtterance.onerror = () => stopTTS();

  speechSynthesis.speak(ttsUtterance);
}

function stopTTS() {
  speechSynthesis.cancel();
  ttsUtterance = null;

  ttsPlaying = false;
  ttsPaused = false;

  // Remove all highlights (sentences and words)
  document.querySelectorAll('.tts-speaking').forEach(el => {
    el.classList.remove('tts-speaking');
  });

  ttsSentences = [];
  ttsCurrentIndex = 0;

  // Reset player controls
  const audioPlay = document.getElementById('audio-play');
  const audioPause = document.getElementById('audio-pause');
  const audioStatus = document.getElementById('audio-status');

  audioPlay?.classList.remove('hidden');
  audioPause?.classList.add('hidden');
  if (audioStatus) audioStatus.textContent = 'Ready';
}

// Toast notification helper
function showToast(message, type = 'info') {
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
}

// Finished reading prompt
function showFinishedPrompt() {
  // Don't show if already shown, dismissed, or article is already read
  if (finishedPromptShown || finishedPromptDismissed || article?.read) {
    return;
  }

  const prompt = document.getElementById('finished-prompt');
  if (!prompt) return;

  finishedPromptShown = true;
  prompt.classList.remove('hidden');
}

function hideFinishedPrompt() {
  const prompt = document.getElementById('finished-prompt');
  if (prompt) {
    prompt.classList.add('hidden');
  }
  finishedPromptShown = false;
}

function setupFinishedPrompt() {
  const yesBtn = document.getElementById('finished-yes');
  const noBtn = document.getElementById('finished-no');

  yesBtn?.addEventListener('click', async () => {
    // Mark as read and clear progress
    await updateArticle({ read: true, progress: null });
    article.read = true;
    article.progress = null;

    // Update UI
    markReadBtn.textContent = 'Mark Unread';
    markReadBtn.classList.remove('highlight-action');

    // Move to read folder if not already there
    if (article.folder !== 'read') {
      await updateArticle({ folder: 'read' });
      article.folder = 'read';
      deleteBtn.classList.remove('hidden');
    }

    hideFinishedPrompt();
    finishedPromptDismissed = true;

    showToast('Marked as read!');
  });

  noBtn?.addEventListener('click', () => {
    // Keep progress at 100%, stay unread
    hideFinishedPrompt();
    finishedPromptDismissed = true;
  });
}

// Check if article is finished (for both scroll and TTS)
function checkArticleFinished(source = 'scroll') {
  // Don't trigger if article is already read or prompt was dismissed
  if (article?.read || finishedPromptDismissed) {
    return;
  }

  if (source === 'scroll') {
    // Check if scroll progress is at 100%
    const scrollTop = window.scrollY;
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    const progress = docHeight > 0 ? (scrollTop / docHeight) * 100 : 0;

    if (progress >= 98) {
      showFinishedPrompt();
    }
  } else if (source === 'tts') {
    // TTS finished last sentence
    showFinishedPrompt();
  }
}

// Highlights
let highlights = [];

function loadHighlights() {
  const stored = localStorage.getItem(`highlights-${slug}`);
  highlights = stored ? JSON.parse(stored) : [];
  updateHighlightsCount();
  renderHighlightsSidebar();
  applyHighlightsToContent();
}

function saveHighlights() {
  localStorage.setItem(`highlights-${slug}`, JSON.stringify(highlights));
  updateHighlightsCount();
}

function updateHighlightsCount() {
  const countEl = document.getElementById('highlights-count');
  if (countEl) {
    countEl.textContent = highlights.length > 0 ? highlights.length : '';
  }
}

function addHighlight(text, context) {
  const highlight = {
    id: Date.now().toString(36),
    text: text.trim(),
    context: context.trim().slice(0, 100),
    createdAt: new Date().toISOString()
  };
  highlights.push(highlight);
  saveHighlights();
  renderHighlightsSidebar();
  applyHighlightsToContent();
}

function removeHighlight(id) {
  highlights = highlights.filter(h => h.id !== id);
  saveHighlights();
  renderHighlightsSidebar();
  applyHighlightsToContent();
}

function renderHighlightsSidebar() {
  const list = document.getElementById('highlights-list');
  if (!list) return;

  if (highlights.length === 0) {
    list.innerHTML = '<div class="no-highlights">No highlights yet. Select text to highlight.</div>';
    return;
  }

  list.innerHTML = highlights.map(h => `
    <div class="highlight-item" data-id="${h.id}">
      <div class="highlight-text">${escapeHtml(h.text)}</div>
      <button class="remove-highlight" data-id="${h.id}" aria-label="Remove highlight">&times;</button>
    </div>
  `).join('');

  // Add click handlers for removal
  list.querySelectorAll('.remove-highlight').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      removeHighlight(btn.dataset.id);
    });
  });

  // Add click handlers to scroll to highlight
  list.querySelectorAll('.highlight-item').forEach(item => {
    item.addEventListener('click', () => {
      const text = highlights.find(h => h.id === item.dataset.id)?.text;
      if (text) {
        scrollToHighlight(text);
      }
    });
  });
}

function scrollToHighlight(text) {
  const marks = contentEl.querySelectorAll('mark.user-highlight');
  for (const mark of marks) {
    if (mark.textContent === text) {
      mark.scrollIntoView({ behavior: 'smooth', block: 'center' });
      mark.classList.add('highlight-flash');
      setTimeout(() => mark.classList.remove('highlight-flash'), 1500);
      break;
    }
  }
}

function applyHighlightsToContent() {
  if (!article) return;

  // Get the clean content (already extracted from TOC)
  const content = stripEmbeddedToc(article.content);
  let html = markdownToHtml(content);

  // Apply each highlight
  highlights.forEach(h => {
    const escapedText = h.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(${escapedText})`, 'gi');
    html = html.replace(regex, '<mark class="user-highlight">$1</mark>');
  });

  contentEl.innerHTML = html;
}

function setupHighlighter() {
  const highlightBtn = document.getElementById('highlight-btn');
  const toggleBtn = document.getElementById('toggle-highlights');
  const sidebar = document.getElementById('highlights-sidebar');
  const closeBtn = document.getElementById('close-highlights');

  // Show floating button on text selection
  document.addEventListener('mouseup', (e) => {
    const selection = window.getSelection();
    const text = selection.toString().trim();

    if (text.length > 0 && contentEl.contains(selection.anchorNode)) {
      // Position button near selection
      const range = selection.getRangeAt(0);
      const rect = range.getBoundingClientRect();

      highlightBtn.style.top = `${rect.top + window.scrollY - 40}px`;
      highlightBtn.style.left = `${rect.left + (rect.width / 2) - 20}px`;
      highlightBtn.classList.remove('hidden');
    } else if (!highlightBtn.contains(e.target)) {
      highlightBtn.classList.add('hidden');
    }
  });

  // Add highlight on button click
  highlightBtn?.addEventListener('click', () => {
    const selection = window.getSelection();
    const text = selection.toString().trim();

    if (text.length > 0) {
      // Get some context
      const range = selection.getRangeAt(0);
      const container = range.commonAncestorContainer;
      const context = container.textContent || '';

      addHighlight(text, context);
      selection.removeAllRanges();
      highlightBtn.classList.add('hidden');
    }
  });

  // Toggle sidebar
  toggleBtn?.addEventListener('click', () => {
    sidebar?.classList.toggle('hidden');
  });

  // Close sidebar
  closeBtn?.addEventListener('click', () => {
    sidebar?.classList.add('hidden');
  });

  // Load existing highlights
  loadHighlights();
}

// Start
init();
