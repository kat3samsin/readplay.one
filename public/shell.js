// Shell UI - Persistent elements that stay across view changes
// Handles: sidebar, theme picker, mobile menu, save URL, player bar

(function() {
  'use strict';

  // Initialize shell UI
  function initShell() {
    setupSaveUrl();
    setupThemePicker();
    setupMobileSidebar();
    setupPlayerBar();
    setupPlayerListeners();
  }

  // Add Link Modal functionality
  function setupSaveUrl() {
    const addLinkBtn = document.getElementById('add-link-btn');
    const modal = document.getElementById('add-link-modal');
    const modalBackdrop = modal?.querySelector('.modal-backdrop');
    const modalClose = modal?.querySelector('.modal-close');
    const urlInput = document.getElementById('url-input');
    const saveBtn = document.getElementById('save-btn');

    // Open modal
    addLinkBtn?.addEventListener('click', openModal);

    // Close modal
    modalBackdrop?.addEventListener('click', closeModal);
    modalClose?.addEventListener('click', closeModal);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !modal?.classList.contains('hidden')) {
        closeModal();
      }
    });

    // Save URL
    saveBtn?.addEventListener('click', handleSaveUrl);
    urlInput?.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') handleSaveUrl();
    });

    function openModal() {
      modal?.classList.remove('hidden');
      urlInput?.focus();
    }

    function closeModal() {
      modal?.classList.add('hidden');
      if (urlInput) urlInput.value = '';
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
            closeModal();
            window.Router?.navigate(`/reader.html?slug=${existing.slug}`);
            return;
          } else {
            await saveArticleUrl(url, true);
          }
        }

        closeModal();

        // Refresh current view if it displays articles
        if (window.Router?.currentView === 'dashboard' && window.DashboardView) {
          await window.DashboardView.loadArticles();
          window.DashboardView.render();
        } else if (window.Router?.currentView === 'library' && window.LibraryView) {
          await window.LibraryView.loadArticles();
          window.LibraryView.render();
        }
      } catch (err) {
        alert('Error: ' + err.message);
      } finally {
        saveBtn.disabled = false;
        saveBtn.classList.remove('loading');
      }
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

    // Export for router to use
    window.closeMobileSidebar = closeSidebar;
  }

  // Player bar
  function setupPlayerBar() {
    const playBtn = document.getElementById('player-play');
    const pauseBtn = document.getElementById('player-pause');
    const rewindBtn = document.getElementById('player-rewind');
    const forwardBtn = document.getElementById('player-forward');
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

    rewindBtn?.addEventListener('click', () => {
      window.globalPlayer?.seekBySeconds(-15);
    });

    forwardBtn?.addEventListener('click', () => {
      window.globalPlayer?.seekBySeconds(15);
    });


    progressBar?.addEventListener('input', (e) => {
      window.globalPlayer?.seekToPercent(parseFloat(e.target.value));
    });

    // Voice select - show only practical voices, prioritize premium
    function populateVoices() {
      if (!voiceSelect) return;
      const voices = speechSynthesis.getVoices().filter(v => v.lang.startsWith('en'));

      const priorityNames = [
        'Zoe (Premium)', 'Ava (Premium)', 'Samantha (Premium)',
        'Zoe (Enhanced)', 'Ava (Enhanced)', 'Samantha (Enhanced)',
        'Zoe', 'Ava', 'Samantha', 'Daniel', 'Karen'
      ];

      const priorityVoices = priorityNames
        .map(name => voices.find(v => v.name.includes(name.split(' ')[0]) &&
          (name.includes('Premium') ? v.name.includes('Premium') :
           name.includes('Enhanced') ? v.name.includes('Enhanced') :
           !v.name.includes('Premium') && !v.name.includes('Enhanced'))))
        .filter(Boolean);

      const uniqueVoices = [...new Map(priorityVoices.map(v => [v.name, v])).values()];
      const voicesToShow = uniqueVoices.length > 0 ? uniqueVoices : voices.slice(0, 5);

      voiceSelect.innerHTML = voicesToShow.map(v => {
        const originalIndex = voices.indexOf(v);
        const label = v.name.replace('Microsoft ', '').replace(' Online (Natural)', '');
        return `<option value="${originalIndex}">${label}</option>`;
      }).join('');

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

  // Player event listeners
  function setupPlayerListeners() {
    const playBtn = document.getElementById('player-play');
    const pauseBtn = document.getElementById('player-pause');
    const nowPlaying = document.getElementById('player-now-playing');
    const progressBar = document.getElementById('player-progress-bar');
    const timeElapsed = document.getElementById('player-time-elapsed');
    const timeRemaining = document.getElementById('player-time-remaining');

    // Sync player bar with current state on load
    function syncPlayerBar() {
      const status = window.globalPlayer?.getPlayerStatus();
      if (!status) return;

      // Sync play/pause buttons
      if (status.state === 'playing') {
        playBtn?.classList.add('hidden');
        pauseBtn?.classList.remove('hidden');
      } else {
        playBtn?.classList.remove('hidden');
        pauseBtn?.classList.add('hidden');
      }

      // Sync now playing text
      if (nowPlaying) {
        if (status.article?.title) {
          nowPlaying.textContent = status.article.title;
        } else if (status.slug) {
          nowPlaying.textContent = 'Loading...';
        } else {
          nowPlaying.textContent = 'Not playing';
        }
      }

      // Sync progress
      if (progressBar && status.progress !== undefined) {
        progressBar.value = status.progress;
      }
    }

    // Initial sync
    syncPlayerBar();

    // Re-sync when voices are ready (player might have loaded before voices)
    window.globalPlayer?.on('voices-ready', () => {
      syncPlayerBar();
    });

    window.globalPlayer?.on('state-changed', ({ state, slug, mode }) => {
      if (state === 'playing') {
        playBtn?.classList.add('hidden');
        pauseBtn?.classList.remove('hidden');
      } else {
        playBtn?.classList.remove('hidden');
        pauseBtn?.classList.add('hidden');
      }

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
      if (nowPlaying) {
        nowPlaying.textContent = 'Not playing';
      }
    });
  }

  // Initialize when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initShell);
  } else {
    initShell();
  }
})();
