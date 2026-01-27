// Queue TTS Player
// Chains playback of multiple articles using Web Speech API

let queuePlayerState = {
  playing: false,
  paused: false,
  skipping: false,
  currentIndex: 0,
  articles: [],
  utterance: null,
  // Progress tracking
  currentText: '',
  charIndex: 0,
  startTime: 0,
  estimatedDuration: 0
};

// Start queue playback
async function startQueuePlayback() {
  const queueSlugs = JSON.parse(localStorage.getItem('readplay-queue') || '{}').items || [];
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
  const settings = JSON.parse(localStorage.getItem('readplay-queue') || '{}').settings || {};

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

// Restart current article with new settings (for voice/speed changes)
function restartCurrentArticle() {
  if (!queuePlayerState.playing || queuePlayerState.articles.length === 0) return;

  queuePlayerState.skipping = true;
  speechSynthesis.cancel();

  const article = queuePlayerState.articles[queuePlayerState.currentIndex];
  if (article) {
    speakArticleContent(article);
  }
  queuePlayerState.skipping = false;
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

    const settings = JSON.parse(localStorage.getItem('readplay-queue') || '{}').settings || {};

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
  queuePlayerState.currentText = text;
  queuePlayerState.charIndex = 0;

  // Get voice settings
  const savedVoice = localStorage.getItem('tts-voice');
  const savedRate = parseFloat(localStorage.getItem('tts-rate')) || 1.0;

  const voices = speechSynthesis.getVoices().filter(v => v.lang.startsWith('en'));
  if (savedVoice && voices[parseInt(savedVoice)]) {
    utterance.voice = voices[parseInt(savedVoice)];
  }

  utterance.rate = savedRate;
  utterance.pitch = 1.0;

  // Estimate duration: ~150 words/min at 1x, adjusted by rate
  // Average word length ~5 chars + space = 6 chars
  const wordCount = text.length / 6;
  const baseDuration = (wordCount / 150) * 60; // seconds at 1x
  queuePlayerState.estimatedDuration = baseDuration / savedRate;
  queuePlayerState.startTime = Date.now();

  // Initialize progress display
  updateProgress(0, queuePlayerState.estimatedDuration);

  // Track progress via boundary events
  utterance.onboundary = (e) => {
    if (e.name === 'word') {
      queuePlayerState.charIndex = e.charIndex;
      const progress = e.charIndex / text.length;
      const elapsed = (Date.now() - queuePlayerState.startTime) / 1000;
      const remaining = Math.max(0, queuePlayerState.estimatedDuration - elapsed);
      updateProgress(elapsed, remaining, progress * 100);
    }
  };

  utterance.onend = () => {
    // Show completed progress
    updateProgress(queuePlayerState.estimatedDuration, 0, 100);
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

// Update progress bar UI
function updateProgress(elapsed, remaining, percent = 0) {
  const elapsedEl = document.getElementById('queue-time-elapsed');
  const remainingEl = document.getElementById('queue-time-remaining');
  const progressBar = document.getElementById('queue-progress-bar');

  if (elapsedEl) elapsedEl.textContent = formatTime(elapsed);
  if (remainingEl) remainingEl.textContent = '-' + formatTime(remaining);
  if (progressBar) {
    progressBar.value = percent;
    progressBar.disabled = false;
  }
}

// Format seconds as m:ss
function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

// Seek to position in current article
function seekToPosition(percent) {
  if (!queuePlayerState.playing || !queuePlayerState.currentText) return;

  const text = queuePlayerState.currentText;
  const targetChar = Math.floor((percent / 100) * text.length);

  // Find nearest word boundary (don't cut mid-word)
  let seekPos = targetChar;
  while (seekPos > 0 && text[seekPos] !== ' ' && text[seekPos] !== '\n') {
    seekPos--;
  }

  // Cancel current speech
  queuePlayerState.skipping = true;
  speechSynthesis.cancel();

  // Speak from seek position
  const remainingText = text.slice(seekPos).trim();
  if (remainingText.length > 0) {
    // Update start time to account for skipped portion
    const skippedRatio = seekPos / text.length;
    queuePlayerState.startTime = Date.now() - (skippedRatio * queuePlayerState.estimatedDuration * 1000);

    speakTextFromPosition(remainingText, seekPos, text.length);
  }
  queuePlayerState.skipping = false;
}

// Speak text from a specific position (for seeking)
function speakTextFromPosition(text, startChar, totalLength) {
  if (!('speechSynthesis' in window)) return;

  const utterance = new SpeechSynthesisUtterance(text);
  queuePlayerState.utterance = utterance;

  const savedVoice = localStorage.getItem('tts-voice');
  const savedRate = parseFloat(localStorage.getItem('tts-rate')) || 1.0;

  const voices = speechSynthesis.getVoices().filter(v => v.lang.startsWith('en'));
  if (savedVoice && voices[parseInt(savedVoice)]) {
    utterance.voice = voices[parseInt(savedVoice)];
  }

  utterance.rate = savedRate;
  utterance.pitch = 1.0;

  utterance.onboundary = (e) => {
    if (e.name === 'word') {
      const actualChar = startChar + e.charIndex;
      queuePlayerState.charIndex = actualChar;
      const progress = actualChar / totalLength;
      const elapsed = (Date.now() - queuePlayerState.startTime) / 1000;
      const remaining = Math.max(0, queuePlayerState.estimatedDuration - elapsed);
      updateProgress(elapsed, remaining, progress * 100);
    }
  };

  utterance.onend = () => {
    if (queuePlayerState.skipping) return;

    updateProgress(queuePlayerState.estimatedDuration, 0, 100);

    const settings = JSON.parse(localStorage.getItem('readplay-queue') || '{}').settings || {};
    if (settings.autoAdvance && queuePlayerState.playing) {
      setTimeout(() => {
        queuePlayerState.currentIndex++;
        playCurrentArticle();
      }, 1500);
    }
  };

  utterance.onerror = (e) => {
    if (e.error === 'interrupted' || queuePlayerState.skipping) return;
    console.error('TTS error:', e);
    stopQueuePlayback();
  };

  speechSynthesis.speak(utterance);
}

// Setup progress bar seek listener
function setupProgressSeek() {
  const progressBar = document.getElementById('queue-progress-bar');
  if (progressBar) {
    progressBar.addEventListener('input', (e) => {
      if (queuePlayerState.playing && !queuePlayerState.paused) {
        seekToPosition(parseFloat(e.target.value));
      }
    });
  }
}

// Initialize seek on DOM ready
document.addEventListener('DOMContentLoaded', setupProgressSeek);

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
  updatePlayerControls();
}

function hideQueuePlayer() {
  // Reset to initial state - show play, hide pause
  document.getElementById('queue-play')?.classList.remove('hidden');
  document.getElementById('queue-pause')?.classList.add('hidden');
  updateNowPlaying('');
  resetProgress();
}

function resetProgress() {
  const elapsedEl = document.getElementById('queue-time-elapsed');
  const remainingEl = document.getElementById('queue-time-remaining');
  const progressBar = document.getElementById('queue-progress-bar');

  if (elapsedEl) elapsedEl.textContent = '0:00';
  if (remainingEl) remainingEl.textContent = '-0:00';
  if (progressBar) {
    progressBar.value = 0;
    progressBar.disabled = true;
  }
}

function updateNowPlaying(text) {
  const el = document.getElementById('queue-now-playing');
  if (el) el.textContent = text;
}

function updatePlayerControls() {
  const playBtn = document.getElementById('queue-play');
  const pauseBtn = document.getElementById('queue-pause');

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

// Event listeners are now set up in app.js

// Stop playback when navigating away
window.addEventListener('beforeunload', () => {
  if (queuePlayerState.playing) {
    speechSynthesis.cancel();
  }
});
