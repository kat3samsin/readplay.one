// Global TTS Player for readplay
// Unified player that handles both single article and queue playback
// Uses BroadcastChannel to sync across tabs

const CHANNEL_NAME = 'readplay-player-sync';

// Player state
const globalPlayer = {
  mode: 'idle',         // idle | single | queue
  state: 'stopped',     // stopped | playing | paused
  currentSlug: null,
  currentArticle: null,
  sentences: [],
  currentIndex: 0,
  utterance: null,

  // Progress tracking
  charIndex: 0,
  startTime: 0,
  estimatedDuration: 0,

  // Queue playback history for back navigation
  playedHistory: [],

  // DOM attachment for highlighting in reader
  domAttached: false,
  boundaryEventsSeen: false,
  wordFallbackTimer: null,
  fallbackWordIndex: 0
};

// Broadcast channel for cross-tab sync
let playerChannel = null;
if (typeof BroadcastChannel !== 'undefined') {
  playerChannel = new BroadcastChannel(CHANNEL_NAME);
}

// Event listeners
const playerListeners = new Map();

function onPlayer(event, callback) {
  if (!playerListeners.has(event)) {
    playerListeners.set(event, new Set());
  }
  playerListeners.get(event).add(callback);
  return () => playerListeners.get(event).delete(callback);
}

function emitPlayerEvent(event, data) {
  if (playerListeners.has(event)) {
    playerListeners.get(event).forEach(cb => cb(data));
  }
}

// Broadcast to other tabs
function broadcastPlayer(action, payload) {
  if (playerChannel) {
    playerChannel.postMessage({ action, payload, timestamp: Date.now() });
  }
}

// Handle broadcast from other tabs
if (playerChannel) {
  playerChannel.onmessage = (event) => {
    const { action, payload } = event.data;

    switch (action) {
      case 'player-started':
        // Another tab started playing - stop local playback
        if (globalPlayer.state === 'playing') {
          stopPlaybackInternal(false); // Don't broadcast back
        }
        break;
      case 'player-stopped':
        emitPlayerEvent('state-changed', { state: 'stopped', slug: null });
        break;
    }
  };
}

// Get TTS settings
function getVoice() {
  const voices = speechSynthesis.getVoices().filter(v => v.lang.startsWith('en'));
  if (voices.length === 0) return null; // Voices not loaded yet

  const savedVoice = localStorage.getItem('tts-voice');
  if (savedVoice && voices[parseInt(savedVoice)]) {
    return voices[parseInt(savedVoice)];
  }
  // Default to first premium/enhanced voice or first available
  const preferred = ['Premium', 'Enhanced', 'Ava', 'Zoe', 'Samantha', 'Daniel'];
  const preferredVoice = voices.find(v => preferred.some(p => v.name.includes(p)));
  return preferredVoice || voices[0];
}

function getRate() {
  return parseFloat(localStorage.getItem('tts-rate')) || 1.0;
}

// Prepare sentences from article content element
function prepareSentencesFromElement(contentEl) {
  const sentences = [];
  let wordIndex = 0;

  const elements = contentEl.querySelectorAll('p, h1, h2, h3, h4, li, blockquote');

  elements.forEach(el => {
    const text = el.textContent || '';
    const sentenceMatches = text.match(/[^.!?]*[.!?]+[\s]*/g) || [text];

    sentenceMatches.forEach(sentence => {
      const trimmed = sentence.trim();
      if (trimmed.length > 0) {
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

        sentences.push({
          id: `tts-sentence-${sentences.length}`,
          text: trimmed,
          element: el,
          words
        });
      }
    });
  });

  return sentences;
}

// Prepare sentences from markdown text (for queue playback without DOM)
function prepareSentencesFromText(text) {
  const sentences = [];
  let wordIndex = 0;

  // Strip markdown
  const cleanText = text
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, '')
    .replace(/`{1,3}[^`]*`{1,3}/g, '')
    .replace(/^>\s+/gm, '')
    .replace(/^[-*+]\s+/gm, '')
    .replace(/^\d+\.\s+/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  // Split into paragraphs then sentences
  const paragraphs = cleanText.split(/\n\n+/);

  paragraphs.forEach(para => {
    const sentenceMatches = para.match(/[^.!?]*[.!?]+[\s]*/g) || [para];

    sentenceMatches.forEach(sentence => {
      const trimmed = sentence.trim();
      if (trimmed.length > 0) {
        const words = [];
        trimmed.replace(/\S+/g, (word, offset) => {
          words.push({
            id: `tts-word-${wordIndex++}`,
            text: word,
            charOffset: offset
          });
          return word;
        });

        sentences.push({
          id: `tts-sentence-${sentences.length}`,
          text: trimmed,
          element: null,
          words
        });
      }
    });
  });

  return sentences;
}

// Wrap sentences in DOM for word-by-word highlighting
function wrapSentencesInDOM(sentences, contentEl) {
  const elements = contentEl.querySelectorAll('p, h1, h2, h3, h4, li, blockquote');

  elements.forEach(el => {
    const text = el.textContent || '';
    const relatedSentences = sentences.filter(s => s.element === el);

    if (relatedSentences.length === 0) return;

    let newHtml = '';
    let remaining = text;

    relatedSentences.forEach(sentenceData => {
      const trimmed = sentenceData.text;
      const idx = remaining.indexOf(trimmed);

      if (idx !== -1) {
        newHtml += remaining.substring(0, idx);

        // Wrap each word
        let sentenceHtml = trimmed;
        [...sentenceData.words].reverse().forEach(word => {
          const before = sentenceHtml.substring(0, word.charOffset);
          const after = sentenceHtml.substring(word.charOffset + word.text.length);
          sentenceHtml = before + `<span class="tts-word" id="${word.id}">${word.text}</span>` + after;
        });

        newHtml += `<span class="tts-sentence" id="${sentenceData.id}">${sentenceHtml}</span>`;
        remaining = remaining.substring(idx + trimmed.length);
      }
    });

    newHtml += remaining;

    if (relatedSentences.length > 0) {
      el.innerHTML = newHtml;
    }
  });
}

function findWordForChar(sentence, charIndex) {
  if (!sentence?.words?.length) return null;
  const clampedIndex = Math.max(0, Math.min(charIndex ?? 0, sentence.text.length - 1));
  const direct = sentence.words.find(w =>
    clampedIndex >= w.charOffset && clampedIndex < w.charOffset + w.text.length
  );
  if (direct) return direct;
  // Some voices fire boundary events at punctuation/end of sentence – fall back to last word
  return clampedIndex >= sentence.text.length
    ? sentence.words[sentence.words.length - 1]
    : null;
}

function setActiveWord(wordId) {
  document.querySelectorAll('.tts-word.tts-speaking').forEach(el => {
    el.classList.remove('tts-speaking');
  });

  if (!wordId) return;
  const el = document.getElementById(wordId);
  if (el) el.classList.add('tts-speaking');
}

function clearWordFallbackTimer() {
  if (globalPlayer.wordFallbackTimer) {
    clearInterval(globalPlayer.wordFallbackTimer);
    globalPlayer.wordFallbackTimer = null;
  }
}

function startWordFallbackTimer(sentence) {
  clearWordFallbackTimer();
  if (!sentence?.words?.length) return;

  globalPlayer.fallbackWordIndex = 0;
  const wordsPerMinute = 180;
  const interval = Math.max(80, (60 / wordsPerMinute / getRate()) * 1000);

  globalPlayer.wordFallbackTimer = setInterval(() => {
    if (globalPlayer.boundaryEventsSeen) {
      clearWordFallbackTimer();
      return;
    }

    if (globalPlayer.state !== 'playing') {
      return;
    }

    const word = sentence.words[globalPlayer.fallbackWordIndex++];
    if (!word) {
      clearWordFallbackTimer();
      return;
    }

    if (globalPlayer.domAttached) {
      setActiveWord(word.id);
    }
  }, interval);
}

// Start playback of a single article from DOM
function playSingleArticle(contentEl, slug, startIndex = 0) {
  stopPlaybackInternal(false);

  globalPlayer.mode = 'single';
  globalPlayer.currentSlug = slug;
  globalPlayer.sentences = prepareSentencesFromElement(contentEl);
  globalPlayer.currentIndex = Math.max(0, Math.min(startIndex, globalPlayer.sentences.length - 1));
  globalPlayer.domAttached = true;

  if (globalPlayer.sentences.length === 0) {
    emitPlayerEvent('error', { message: 'No content to play' });
    return;
  }

  // Wrap sentences for highlighting
  wrapSentencesInDOM(globalPlayer.sentences, contentEl);

  globalPlayer.state = 'playing';
  broadcastPlayer('player-started', { slug, mode: 'single' });
  emitPlayerEvent('state-changed', { state: 'playing', slug, mode: 'single' });

  speakCurrentSentence();
}

// Attach DOM to ongoing queue playback for highlighting
function attachDOMToPlayback(contentEl, slug) {
  // Only attach if we're playing this article
  if (globalPlayer.currentSlug !== slug || globalPlayer.state === 'stopped') {
    return false;
  }

  // Re-prepare sentences from the DOM element
  const domSentences = prepareSentencesFromElement(contentEl);

  // Wrap for highlighting
  wrapSentencesInDOM(domSentences, contentEl);

  // Update the player's sentence references to include DOM elements
  // Match by text content
  globalPlayer.sentences.forEach((s, i) => {
    const match = domSentences.find(ds => ds.text === s.text);
    if (match) {
      globalPlayer.sentences[i].element = match.element;
      globalPlayer.sentences[i].id = match.id;
      globalPlayer.sentences[i].words = match.words;
    }
  });

  globalPlayer.domAttached = true;

  // Scroll to current position
  const currentSentence = globalPlayer.sentences[globalPlayer.currentIndex];
  if (currentSentence) {
    const sentenceEl = document.getElementById(currentSentence.id);
    if (sentenceEl) {
      sentenceEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  return true;
}

// Detach DOM (when leaving reader page)
function detachDOM() {
  globalPlayer.domAttached = false;
}

// Start queue playback
async function playQueue() {
  if (!window.readplayState) {
    emitPlayerEvent('error', { message: 'State not initialized' });
    return;
  }

  const queue = window.readplayState.getQueue();
  if (queue.length === 0) {
    emitPlayerEvent('error', { message: 'Queue is empty' });
    return;
  }

  stopPlaybackInternal(false);

  globalPlayer.mode = 'queue';
  globalPlayer.playedHistory = [];

  await playQueueItem(queue[0]);
}

// Play a specific article from queue
async function playQueueItem(slug) {
  try {
    const response = await fetch(`/api/articles/${slug}`);
    if (!response.ok) throw new Error('Failed to load article');

    const article = await response.json();
    globalPlayer.currentSlug = slug;
    globalPlayer.currentArticle = article;
    globalPlayer.sentences = prepareSentencesFromText(article.content);
    globalPlayer.currentIndex = 0;

    if (globalPlayer.sentences.length === 0) {
      advanceQueuePlayback();
      return;
    }

    globalPlayer.state = 'playing';
    broadcastPlayer('player-started', { slug, mode: 'queue' });
    emitPlayerEvent('state-changed', { state: 'playing', slug, mode: 'queue' });
    emitPlayerEvent('article-changed', { article, slug });

    // Announce title if enabled
    const settings = window.readplayState?.getSettings() || {};
    if (settings.announceTitle && globalPlayer.playedHistory.length > 0) {
      announceTitle(article.title, () => speakCurrentSentence());
    } else {
      speakCurrentSentence();
    }
  } catch (err) {
    emitPlayerEvent('error', { message: err.message });
    advanceQueuePlayback();
  }
}

// Announce article title
function announceTitle(title, callback) {
  const utterance = new SpeechSynthesisUtterance(`Now playing: ${title}`);
  const voice = getVoice();
  if (voice) utterance.voice = voice;
  utterance.rate = getRate();
  utterance.onend = callback;
  utterance.onerror = callback;
  speechSynthesis.cancel();
  speechSynthesis.speak(utterance);
}

// Speak current sentence
function speakCurrentSentence() {
  if (globalPlayer.currentIndex >= globalPlayer.sentences.length) {
    handlePlaybackComplete();
    return;
  }

  if (globalPlayer.state !== 'playing') return;

  const sentence = globalPlayer.sentences[globalPlayer.currentIndex];

  // Scroll to sentence if DOM is attached
  if (globalPlayer.domAttached) {
    const sentenceEl = document.getElementById(sentence.id);
    if (sentenceEl) {
      sentenceEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  // Emit sentence start event
  emitPlayerEvent('sentence-start', { sentenceIndex: globalPlayer.currentIndex, sentenceId: sentence.id });

  globalPlayer.utterance = new SpeechSynthesisUtterance(sentence.text);
  const voice = getVoice();
  if (voice) globalPlayer.utterance.voice = voice;
  globalPlayer.utterance.rate = getRate();
  globalPlayer.boundaryEventsSeen = false;
  startWordFallbackTimer(sentence);

  // Word-by-word highlighting
  globalPlayer.utterance.onboundary = (event) => {
    const isWordBoundary = !event.name || event.name === 'word';
    if (isWordBoundary) {
      if (!globalPlayer.boundaryEventsSeen) {
        globalPlayer.boundaryEventsSeen = true;
        clearWordFallbackTimer();
      }

      const word = findWordForChar(sentence, event.charIndex);

      emitPlayerEvent('word', {
        sentenceIndex: globalPlayer.currentIndex,
        sentenceId: sentence.id,
        wordId: word?.id,
        charIndex: event.charIndex
      });

      if (globalPlayer.domAttached) {
        setActiveWord(word?.id);
      }
    }

    // Emit progress
    const totalSentences = globalPlayer.sentences.length;
    const progress = ((globalPlayer.currentIndex + (event.charIndex / sentence.text.length)) / totalSentences) * 100;
    emitPlayerEvent('progress', { percent: progress, sentenceIndex: globalPlayer.currentIndex });
  };

  globalPlayer.utterance.onend = () => {
    // Clear word highlight
    if (globalPlayer.domAttached) {
      setActiveWord(null);
    }
    clearWordFallbackTimer();

    globalPlayer.currentIndex++;
    emitPlayerEvent('sentence-end', { sentenceIndex: globalPlayer.currentIndex - 1 });

    if (globalPlayer.state === 'playing') {
      speakCurrentSentence();
    }
  };

  globalPlayer.utterance.onerror = (e) => {
    if (e.error === 'interrupted' || e.error === 'canceled') return;
    console.error('TTS error:', e.error);
    emitPlayerEvent('error', { message: `Speech error: ${e.error}` });
    clearWordFallbackTimer();
    stopPlayback();
  };

  // Cancel any existing speech and speak new utterance
  speechSynthesis.cancel();
  speechSynthesis.speak(globalPlayer.utterance);
}

// Handle when an article finishes playing
function handlePlaybackComplete() {
  if (globalPlayer.mode === 'queue') {
    advanceQueuePlayback();
  } else {
    // Single mode - just stop
    emitPlayerEvent('complete', { slug: globalPlayer.currentSlug });
    stopPlayback();
  }
}

// Advance to next article in queue
function advanceQueuePlayback() {
  if (!window.readplayState) return;

  const settings = window.readplayState.getSettings() || {};

  // Add current to history
  if (globalPlayer.currentSlug) {
    globalPlayer.playedHistory.push(globalPlayer.currentSlug);
  }

  // Advance the queue
  const result = window.readplayState.advanceQueue();

  if (result.success && result.next) {
    if (settings.autoAdvance) {
      // Brief pause before next article
      setTimeout(() => playQueueItem(result.next), 1500);
    } else {
      // Manual mode - notify and wait
      emitPlayerEvent('article-finished', {
        finished: result.finished,
        next: result.next,
        waitingForUser: true
      });
      globalPlayer.state = 'paused';
      emitPlayerEvent('state-changed', { state: 'paused', slug: result.next, mode: 'queue' });
    }
  } else {
    // Queue finished
    emitPlayerEvent('queue-complete', { played: globalPlayer.playedHistory });
    stopPlayback();
  }
}

// Go to previous article in queue
async function previousArticle() {
  if (globalPlayer.mode !== 'queue' || globalPlayer.playedHistory.length === 0) return;

  const previousSlug = globalPlayer.playedHistory.pop();

  // Re-insert current at front of queue
  if (globalPlayer.currentSlug) {
    window.readplayState?.previousInQueue(globalPlayer.currentSlug);
  }

  await playQueueItem(previousSlug);
}

// Skip to next article in queue
async function nextArticle() {
  if (globalPlayer.mode !== 'queue') return;

  speechSynthesis.cancel();
  advanceQueuePlayback();
}

// Pause playback
function pausePlayback() {
  if (globalPlayer.state !== 'playing') return;

  speechSynthesis.pause();
  globalPlayer.state = 'paused';
  emitPlayerEvent('state-changed', { state: 'paused', slug: globalPlayer.currentSlug, mode: globalPlayer.mode });
}

// Resume playback
function resumePlayback() {
  if (globalPlayer.state !== 'paused') return;

  speechSynthesis.resume();
  globalPlayer.state = 'playing';
  emitPlayerEvent('state-changed', { state: 'playing', slug: globalPlayer.currentSlug, mode: globalPlayer.mode });
}

// Stop playback (internal, with broadcast option)
function stopPlaybackInternal(broadcast = true) {
  speechSynthesis.cancel();

  // Clear highlights
  setActiveWord(null);
  clearWordFallbackTimer();

  globalPlayer.state = 'stopped';
  globalPlayer.mode = 'idle';
  globalPlayer.currentSlug = null;
  globalPlayer.currentArticle = null;
  globalPlayer.sentences = [];
  globalPlayer.currentIndex = 0;
  globalPlayer.utterance = null;
  globalPlayer.domAttached = false;

  if (broadcast) {
    broadcastPlayer('player-stopped', {});
  }

  emitPlayerEvent('state-changed', { state: 'stopped', slug: null, mode: 'idle' });
}

// Stop playback (public)
function stopPlayback() {
  stopPlaybackInternal(true);
}

// Seek to a specific sentence index
function seekToSentence(index) {
  if (index < 0 || index >= globalPlayer.sentences.length) return;

  speechSynthesis.cancel();
  globalPlayer.currentIndex = index;

  if (globalPlayer.state === 'playing') {
    speakCurrentSentence();
  }
}

// Seek by percentage
function seekToPercent(percent) {
  const index = Math.floor((percent / 100) * globalPlayer.sentences.length);
  seekToSentence(index);
}

function estimateTotalDurationSeconds() {
  const WORDS_PER_MINUTE = 180;
  const totalWords = globalPlayer.sentences.reduce((sum, sentence) => {
    if (sentence.words?.length) return sum + sentence.words.length;
    const words = sentence.text ? sentence.text.trim().split(/\s+/).filter(Boolean).length : 0;
    return sum + words;
  }, 0);

  if (totalWords === 0) return 0;
  const baseSeconds = (totalWords / WORDS_PER_MINUTE) * 60;
  return baseSeconds / getRate();
}

function seekBySeconds(seconds) {
  if (!globalPlayer.sentences.length) return;
  const duration = estimateTotalDurationSeconds();
  if (!duration) return;

  const total = globalPlayer.sentences.length;
  const currentFraction = total > 0 ? globalPlayer.currentIndex / total : 0;
  const targetFraction = Math.min(1, Math.max(0, currentFraction + (seconds / duration)));
  const targetIndex = Math.floor(targetFraction * total);
  seekToSentence(targetIndex);
}

// Get current player status
function getPlayerStatus() {
  return {
    mode: globalPlayer.mode,
    state: globalPlayer.state,
    slug: globalPlayer.currentSlug,
    article: globalPlayer.currentArticle ? {
      title: globalPlayer.currentArticle.title,
      author: globalPlayer.currentArticle.author
    } : null,
    progress: globalPlayer.sentences.length > 0
      ? (globalPlayer.currentIndex / globalPlayer.sentences.length) * 100
      : 0,
    sentenceIndex: globalPlayer.currentIndex,
    totalSentences: globalPlayer.sentences.length
  };
}

// Change voice mid-playback
function changeVoice(voiceIndex) {
  localStorage.setItem('tts-voice', voiceIndex.toString());

  if (globalPlayer.state === 'playing') {
    speechSynthesis.cancel();
    speakCurrentSentence();
  }
}

// Change rate mid-playback
function changeRate(rate) {
  rate = Math.max(0.5, Math.min(2, rate));
  localStorage.setItem('tts-rate', rate.toString());

  if (globalPlayer.state === 'playing') {
    speechSynthesis.cancel();
    speakCurrentSentence();
  }
}

// Initialize voice list when ready
if ('speechSynthesis' in window) {
  speechSynthesis.onvoiceschanged = () => {
    emitPlayerEvent('voices-ready', { voices: speechSynthesis.getVoices() });
  };
}

// Export the API
window.globalPlayer = {
  // Playback control
  playSingleArticle,
  playQueue,
  playQueueItem,
  pausePlayback,
  resumePlayback,
  stopPlayback,

  // Navigation
  previousArticle,
  nextArticle,
  seekToSentence,
  seekToPercent,
  seekBySeconds,

  // Settings
  changeVoice,
  changeRate,
  getVoice,
  getRate,

  // Status
  getPlayerStatus,

  // DOM attachment for reader sync
  attachDOMToPlayback,
  detachDOM,

  // Events
  on: onPlayer
};
