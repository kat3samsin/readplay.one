// Queue TTS Player
// Chains playback of multiple articles using Web Speech API

let queuePlayerState = {
  playing: false,
  paused: false,
  skipping: false,
  currentIndex: 0,
  articles: [],
  utterance: null
};

// Start queue playback
async function startQueuePlayback() {
  const queueSlugs = JSON.parse(localStorage.getItem('sqrl-queue') || '{}').items || [];
  if (queueSlugs.length === 0) return;

  // Fetch all article content
  const articles = [];
  for (const slug of queueSlugs) {
    try {
      const res = await fetch(`/api/articles/${slug}`);
      if (res.ok) {
        articles.push(await res.json());
      }
    } catch (e) {
      console.error('Failed to fetch article:', slug, e);
    }
  }

  if (articles.length === 0) {
    alert('No articles could be loaded');
    return;
  }

  queuePlayerState.articles = articles;
  queuePlayerState.currentIndex = 0;
  queuePlayerState.playing = true;
  queuePlayerState.paused = false;

  showQueuePlayer();
  playCurrentArticle();
}

// Play current article in queue
function playCurrentArticle() {
  const { articles, currentIndex } = queuePlayerState;
  if (currentIndex >= articles.length) {
    stopQueuePlayback();
    return;
  }

  const article = articles[currentIndex];
  const settings = JSON.parse(localStorage.getItem('sqrl-queue') || '{}').settings || {};

  // Update UI
  updateNowPlaying(article.title);
  highlightQueueItem(article.slug);

  // Announce title if enabled
  if (settings.announceTitle && currentIndex > 0) {
    speakText(`Next: ${article.title}`, () => {
      speakArticleContent(article);
    });
  } else {
    speakArticleContent(article);
  }
}

// Speak article content
function speakArticleContent(article) {
  // Strip markdown formatting for cleaner speech
  const text = stripMarkdown(article.content);

  speakText(text, () => {
    // If we're skipping, don't auto-advance (skip handles it)
    if (queuePlayerState.skipping) {
      queuePlayerState.skipping = false;
      return;
    }

    const settings = JSON.parse(localStorage.getItem('sqrl-queue') || '{}').settings || {};

    if (settings.autoAdvance && queuePlayerState.playing) {
      // Brief pause then next article
      setTimeout(() => {
        queuePlayerState.currentIndex++;
        playCurrentArticle();
      }, 1500);
    } else {
      // Manual mode - wait for user
      updateNowPlaying(`Finished: ${article.title}`);
    }
  });
}

// Speak text with callback
function speakText(text, onEnd) {
  if (!('speechSynthesis' in window)) {
    alert('Text-to-speech not supported');
    return;
  }

  speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  queuePlayerState.utterance = utterance;

  // Get voice settings
  const savedVoice = localStorage.getItem('tts-voice');
  const savedRate = parseFloat(localStorage.getItem('tts-rate')) || 1.0;

  const voices = speechSynthesis.getVoices().filter(v => v.lang.startsWith('en'));
  if (savedVoice && voices[parseInt(savedVoice)]) {
    utterance.voice = voices[parseInt(savedVoice)];
  }

  utterance.rate = savedRate;
  utterance.pitch = 1.0;

  utterance.onend = () => {
    if (onEnd && queuePlayerState.playing) {
      onEnd();
    }
  };

  utterance.onerror = (e) => {
    // Don't stop on 'interrupted' error (caused by cancel/skip)
    if (e.error === 'interrupted' || queuePlayerState.skipping) {
      return;
    }
    console.error('TTS error:', e);
    stopQueuePlayback();
  };

  speechSynthesis.speak(utterance);
}

// Strip markdown for cleaner speech
function stripMarkdown(md) {
  return md
    .replace(/^#{1,6}\s+/gm, '') // Headers
    .replace(/\*\*(.+?)\*\*/g, '$1') // Bold
    .replace(/\*(.+?)\*/g, '$1') // Italic
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // Links
    .replace(/!\[[^\]]*\]\([^)]+\)/g, '') // Images
    .replace(/`{1,3}[^`]*`{1,3}/g, '') // Code
    .replace(/^>\s+/gm, '') // Blockquotes
    .replace(/^[-*+]\s+/gm, '') // Lists
    .replace(/^\d+\.\s+/gm, '') // Numbered lists
    .replace(/\n{3,}/g, '\n\n') // Multiple newlines
    .trim();
}

// Pause playback
function pauseQueuePlayback() {
  speechSynthesis.pause();
  queuePlayerState.paused = true;
  updatePlayerControls();
}

// Resume playback
function resumeQueuePlayback() {
  speechSynthesis.resume();
  queuePlayerState.paused = false;
  updatePlayerControls();
}

// Go to previous article
function goToPreviousArticle() {
  if (queuePlayerState.currentIndex > 0) {
    queuePlayerState.skipping = true;
    speechSynthesis.cancel();
    queuePlayerState.currentIndex--;
    playCurrentArticle();
    queuePlayerState.skipping = false;
  }
}

// Go to next article
function goToNextArticle() {
  if (queuePlayerState.currentIndex < queuePlayerState.articles.length - 1) {
    queuePlayerState.skipping = true;
    speechSynthesis.cancel();
    queuePlayerState.currentIndex++;
    playCurrentArticle();
    queuePlayerState.skipping = false;
  }
}

// Stop playback
function stopQueuePlayback() {
  speechSynthesis.cancel();
  queuePlayerState.playing = false;
  queuePlayerState.paused = false;
  queuePlayerState.currentIndex = 0;
  queuePlayerState.utterance = null;

  hideQueuePlayer();
  unhighlightAllQueueItems();
}

// UI helpers
function showQueuePlayer() {
  document.getElementById('queue-actions')?.classList.add('hidden');
  document.getElementById('queue-player')?.classList.remove('hidden');
  updatePlayerControls();
}

function hideQueuePlayer() {
  document.getElementById('queue-actions')?.classList.remove('hidden');
  document.getElementById('queue-player')?.classList.add('hidden');
}

function updateNowPlaying(text) {
  const el = document.getElementById('queue-now-playing');
  if (el) el.textContent = text;
}

function updatePlayerControls() {
  const playBtn = document.getElementById('queue-player-play');
  const pauseBtn = document.getElementById('queue-player-pause');

  if (queuePlayerState.paused) {
    playBtn?.classList.remove('hidden');
    pauseBtn?.classList.add('hidden');
  } else {
    playBtn?.classList.add('hidden');
    pauseBtn?.classList.remove('hidden');
  }
}

function highlightQueueItem(slug) {
  document.querySelectorAll('.queue-item').forEach(item => {
    item.classList.toggle('playing', item.dataset.slug === slug);
  });
}

function unhighlightAllQueueItems() {
  document.querySelectorAll('.queue-item.playing').forEach(item => {
    item.classList.remove('playing');
  });
}

// Setup player event listeners
function setupQueuePlayerListeners() {
  document.getElementById('queue-player-back')?.addEventListener('click', goToPreviousArticle);
  document.getElementById('queue-player-play')?.addEventListener('click', resumeQueuePlayback);
  document.getElementById('queue-player-pause')?.addEventListener('click', pauseQueuePlayback);
  document.getElementById('queue-player-forward')?.addEventListener('click', goToNextArticle);
  document.getElementById('queue-player-stop')?.addEventListener('click', stopQueuePlayback);
}

// Initialize when DOM ready
document.addEventListener('DOMContentLoaded', setupQueuePlayerListeners);

// Stop playback when navigating away
window.addEventListener('beforeunload', () => {
  if (queuePlayerState.playing) {
    speechSynthesis.cancel();
  }
});
