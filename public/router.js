// SPA Router for readplay
// Handles client-side navigation without page reloads

const Router = {
  currentView: null,
  currentCleanup: null,

  // Route configuration - maps paths to view modules
  routes: new Map([
    ['/', { view: 'now-playing', getHTML: () => NowPlayingView.getHTML(), init: () => NowPlayingView.init(), cleanup: () => NowPlayingView.cleanup?.() }],
    ['/queue', { view: 'upnext', getHTML: () => UpNextView.getHTML(), init: () => UpNextView.init(), cleanup: () => UpNextView.cleanup?.() }],
    ['/later.html', { view: 'library', getHTML: () => LibraryView.getHTML(), init: () => LibraryView.init(), cleanup: () => LibraryView.cleanup?.() }],
    ['/library', { view: 'library', getHTML: () => LibraryView.getHTML(), init: () => LibraryView.init(), cleanup: () => LibraryView.cleanup?.() }],
    ['/highlights.html', { view: 'highlights', getHTML: () => HighlightsView.getHTML(), init: () => HighlightsView.init(), cleanup: () => HighlightsView.cleanup?.() }],
    ['/highlights', { view: 'highlights', getHTML: () => HighlightsView.getHTML(), init: () => HighlightsView.init(), cleanup: () => HighlightsView.cleanup?.() }],
    ['/reader.html', { view: 'reader', getHTML: (params) => ReaderView.getHTML(params), init: (params) => ReaderView.init(params), cleanup: () => ReaderView.cleanup?.() }],
    ['/reader', { view: 'reader', getHTML: (params) => ReaderView.getHTML(params), init: (params) => ReaderView.init(params), cleanup: () => ReaderView.cleanup?.() }]
  ]),

  async navigate(path, pushState = true) {
    const url = new URL(path, location.origin);
    const route = this.routes.get(url.pathname) || this.routes.get('/');

    // Cleanup current view
    if (this.currentCleanup) {
      try {
        this.currentCleanup();
      } catch (e) {
        console.error('View cleanup error:', e);
      }
    }

    // Update history
    if (pushState) {
      history.pushState({ path }, '', path);
    }

    // Get the container
    const container = document.getElementById('view-container');
    if (!container) {
      console.error('View container not found');
      return;
    }

    // Special handling for reader view - needs slug param
    const params = url.searchParams;

    try {
      // Load new view HTML
      const html = await route.getHTML(params);
      container.innerHTML = html;

      // Update body class for view-specific styling
      document.body.classList.remove('view-dashboard', 'view-library', 'view-highlights', 'view-reader');
      document.body.classList.add(`view-${route.view}`);

      // Initialize new view
      await route.init(params);
      this.currentView = route.view;
      this.currentCleanup = route.cleanup;

      // Update active nav item
      this.updateActiveNav(url.pathname);

      // Close mobile sidebar if open
      window.closeMobileSidebar?.();

      // Scroll to top unless we have a hash
      if (!url.hash) {
        window.scrollTo(0, 0);
      }
    } catch (e) {
      console.error('Navigation error:', e);
      container.innerHTML = `<div class="error-view"><p>Error loading view</p></div>`;
    }
  },

  updateActiveNav(pathname) {
    // Update sidebar nav items
    document.querySelectorAll('.focus-nav .nav-item').forEach(item => {
      const href = item.getAttribute('href');
      if (!href) return;

      // Check if this nav item matches the current path
      let isActive = false;

      if (pathname === '/' || pathname === '/reader.html' || pathname === '/reader') {
        // Now Playing is active for home and reader
        isActive = href === '/';
      } else if (pathname === '/queue') {
        isActive = href === '/queue';
      } else if (pathname === '/later.html' || pathname === '/library') {
        isActive = href === '/library';
      } else if (pathname === '/highlights.html' || pathname === '/highlights') {
        isActive = href === '/highlights';
      }

      item.classList.toggle('active', isActive);
    });
  },

  init() {
    // Intercept all internal link clicks
    document.addEventListener('click', (e) => {
      if (e.defaultPrevented) return;
      const link = e.target.closest('a[href]');
      if (!link) return;

      const href = link.getAttribute('href');
      if (!href) return;

      // Respect modifier keys / alternate buttons so users can open new tabs/windows
      const isModifiedClick = e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0;
      const targetsNewTab = (link.target && link.target !== '_self') || link.hasAttribute('download');
      if (isModifiedClick || targetsNewTab) {
        return;
      }

      // Handle internal links
      if (href.startsWith('/') && !href.startsWith('//')) {
        e.preventDefault();
        this.navigate(href);
        return;
      }

      // Handle hash links within the current page
      if (href.startsWith('#')) {
        e.preventDefault();
        const targetId = href.slice(1);
        const target = document.getElementById(targetId);
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        return;
      }
    });

    // Handle browser back/forward buttons
    window.addEventListener('popstate', (e) => {
      this.navigate(location.pathname + location.search, false);
    });

    // Load initial view
    this.navigate(location.pathname + location.search, false);
  }
};

// Initialize router when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => Router.init());
} else {
  Router.init();
}

// Export for global access
window.Router = Router;
