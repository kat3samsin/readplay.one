// Now Playing View - Shows the active article reader or empty state
// Spotify analogy: Now Playing screen

const NowPlayingView = {
  getHTML() {
    // Check if there's an active article
    const nowSlug = window.readplayState?.getNowPlaying();

    if (nowSlug) {
      // Will redirect to reader in init()
      return `<div class="now-playing-redirect">Loading...</div>`;
    }

    // Empty state - nothing playing
    return `
      <div class="now-playing-empty">
        <div class="empty-state">
          <div class="empty-icon">
            <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
              <circle cx="12" cy="12" r="10"/>
              <polygon points="10 8 16 12 10 16" fill="currentColor"/>
            </svg>
          </div>
          <h2>Nothing playing</h2>
          <p>Pick something from Up Next or Library to start reading</p>
          <div class="empty-actions">
            <a href="/queue" class="empty-btn primary">View Up Next</a>
            <a href="/library" class="empty-btn secondary">Browse Library</a>
          </div>
        </div>
      </div>
    `;
  },

  async init() {
    const nowSlug = window.readplayState?.getNowPlaying();

    if (nowSlug) {
      // Redirect to reader for the active article
      window.Router?.navigate(`/reader.html?slug=${nowSlug}`, false);
      return;
    }

    // Nothing playing - empty state is already rendered
  },

  cleanup() {
    // Nothing to clean up
  }
};

window.NowPlayingView = NowPlayingView;
