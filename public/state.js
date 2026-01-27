// Centralized State Management for readplay
// Handles queue, player state, highlights with cross-tab sync via BroadcastChannel

// Guard against multiple loads
if (window.readplayState) {
  console.log('state.js already loaded');
} else {

const STORAGE_KEY = 'readplay-state';
const QUEUE_MAX = 7;
const CHANNEL_NAME = 'readplay-state-sync';

// Broadcast channel for cross-tab sync
let broadcastChannel = null;
if (typeof BroadcastChannel !== 'undefined') {
  broadcastChannel = new BroadcastChannel(CHANNEL_NAME);
}

// State shape
const readplayState = {
  queue: [],              // max 7 slugs
  playerState: 'idle',    // idle | playing | paused
  currentSlug: null,      // queue[0] when playing
  settings: {
    autoAdvance: true,
    announceTitle: true,
    voice: null,
    rate: 1.0
  }
};

// Initialize state from localStorage
function initState() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const data = JSON.parse(stored);
      readplayState.queue = Array.isArray(data.queue) ? data.queue.slice(0, QUEUE_MAX) : [];
      readplayState.settings = { ...readplayState.settings, ...data.settings };
    }
  } catch (e) {
    console.error('Failed to load state:', e);
  }

  // Listen for cross-tab updates
  if (broadcastChannel) {
    broadcastChannel.onmessage = (event) => {
      handleBroadcast(event.data);
    };
  }
}

// Save state to localStorage
function saveState() {
  const data = {
    queue: readplayState.queue,
    settings: readplayState.settings
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

// Broadcast state change to other tabs
function broadcast(action, payload) {
  if (broadcastChannel) {
    broadcastChannel.postMessage({ action, payload, timestamp: Date.now() });
  }
}

// Handle broadcast from other tabs
function handleBroadcast(message) {
  const { action, payload } = message;

  switch (action) {
    case 'queue-updated':
      readplayState.queue = payload.queue;
      emitEvent('queue-changed', { queue: readplayState.queue });
      break;
    case 'player-state-changed':
      readplayState.playerState = payload.state;
      readplayState.currentSlug = payload.currentSlug;
      emitEvent('player-changed', { state: readplayState.playerState, currentSlug: readplayState.currentSlug });
      break;
    case 'settings-updated':
      readplayState.settings = { ...readplayState.settings, ...payload };
      emitEvent('settings-changed', { settings: readplayState.settings });
      break;
  }
}

// Event emitter for local listeners
const listeners = new Map();

function on(event, callback) {
  if (!listeners.has(event)) {
    listeners.set(event, new Set());
  }
  listeners.get(event).add(callback);
  return () => listeners.get(event).delete(callback);
}

function emitEvent(event, data) {
  if (listeners.has(event)) {
    listeners.get(event).forEach(cb => cb(data));
  }
}

// Queue operations
function getQueue() {
  return [...readplayState.queue];
}

function getNowPlaying() {
  return readplayState.queue[0] || null;
}

function getUpNext() {
  return readplayState.queue.slice(1);
}

function addToQueue(slug) {
  if (readplayState.queue.includes(slug)) {
    return { success: false, reason: 'already-in-queue' };
  }
  if (readplayState.queue.length >= QUEUE_MAX) {
    return { success: false, reason: 'queue-full' };
  }

  readplayState.queue.push(slug);
  saveState();
  broadcast('queue-updated', { queue: readplayState.queue });
  emitEvent('queue-changed', { queue: readplayState.queue, added: slug });
  return { success: true };
}

function removeFromQueue(slug) {
  const index = readplayState.queue.indexOf(slug);
  if (index === -1) {
    return { success: false, reason: 'not-in-queue' };
  }

  readplayState.queue.splice(index, 1);
  saveState();
  broadcast('queue-updated', { queue: readplayState.queue });
  emitEvent('queue-changed', { queue: readplayState.queue, removed: slug });
  return { success: true };
}

function reorderQueue(fromIndex, toIndex) {
  if (fromIndex < 0 || fromIndex >= readplayState.queue.length ||
      toIndex < 0 || toIndex >= readplayState.queue.length) {
    return { success: false, reason: 'invalid-index' };
  }

  const [item] = readplayState.queue.splice(fromIndex, 1);
  readplayState.queue.splice(toIndex, 0, item);
  saveState();
  broadcast('queue-updated', { queue: readplayState.queue });
  emitEvent('queue-changed', { queue: readplayState.queue, reordered: true });
  return { success: true };
}

function clearQueue() {
  readplayState.queue = [];
  saveState();
  broadcast('queue-updated', { queue: readplayState.queue });
  emitEvent('queue-changed', { queue: readplayState.queue, cleared: true });
}

function isInQueue(slug) {
  return readplayState.queue.includes(slug);
}

function getQueuePosition(slug) {
  return readplayState.queue.indexOf(slug);
}

// Player state operations
function setPlayerState(state, currentSlug = null) {
  readplayState.playerState = state;
  readplayState.currentSlug = currentSlug;
  broadcast('player-state-changed', { state, currentSlug });
  emitEvent('player-changed', { state, currentSlug });
}

function getPlayerState() {
  return {
    state: readplayState.playerState,
    currentSlug: readplayState.currentSlug
  };
}

// Advance to next in queue (when current article is finished)
function advanceQueue() {
  if (readplayState.queue.length > 0) {
    const finished = readplayState.queue.shift();
    saveState();
    broadcast('queue-updated', { queue: readplayState.queue });
    emitEvent('queue-changed', { queue: readplayState.queue, advanced: finished });
    return { success: true, finished, next: readplayState.queue[0] || null };
  }
  return { success: false, reason: 'queue-empty' };
}

// Set an article as Now (move to front of queue)
// - If slug is already Now, do nothing
// - If slug is in Up Next, move it to Now position
// - If slug is not in queue, insert at front
// - Previous Now (if unfinished) is removed from queue (returns to Later)
function setNow(slug, options = {}) {
  const { preservePreviousNow = false } = options;
  const currentNow = readplayState.queue[0];

  // Already Now? Do nothing
  if (currentNow === slug) {
    return { success: true, alreadyNow: true };
  }

  // Check if slug is in the queue
  const existingIndex = readplayState.queue.indexOf(slug);

  if (existingIndex > 0) {
    // Slug is in Up Next - remove it from current position
    readplayState.queue.splice(existingIndex, 1);
  }

  // Handle previous Now
  let previousNow = null;
  if (currentNow && !preservePreviousNow) {
    // Remove previous Now (it goes back to Later)
    previousNow = readplayState.queue.shift();
  }

  // Insert new slug at front
  readplayState.queue.unshift(slug);

  // Enforce max queue size
  while (readplayState.queue.length > QUEUE_MAX) {
    readplayState.queue.pop();
  }

  saveState();
  broadcast('queue-updated', { queue: readplayState.queue });
  emitEvent('queue-changed', {
    queue: readplayState.queue,
    nowChanged: true,
    newNow: slug,
    previousNow
  });

  return { success: true, previousNow, newNow: slug };
}

// Go back in queue (re-insert at front)
function previousInQueue(slug) {
  // Insert the previous slug back at the front
  readplayState.queue.unshift(slug);
  if (readplayState.queue.length > QUEUE_MAX) {
    readplayState.queue.pop();
  }
  saveState();
  broadcast('queue-updated', { queue: readplayState.queue });
  emitEvent('queue-changed', { queue: readplayState.queue });
  return { success: true };
}

// Settings operations
function updateSettings(updates) {
  readplayState.settings = { ...readplayState.settings, ...updates };
  saveState();
  broadcast('settings-updated', updates);
  emitEvent('settings-changed', { settings: readplayState.settings });
}

function getSettings() {
  return { ...readplayState.settings };
}

// Highlights operations (stored per-article in localStorage)
function getHighlights(slug) {
  try {
    const stored = localStorage.getItem(`highlights-${slug}`);
    return stored ? JSON.parse(stored) : [];
  } catch {
    return [];
  }
}

function saveHighlight(slug, highlight) {
  const highlights = getHighlights(slug);
  highlights.push({
    id: Date.now().toString(36),
    text: highlight.text,
    context: highlight.context || '',
    createdAt: new Date().toISOString()
  });
  localStorage.setItem(`highlights-${slug}`, JSON.stringify(highlights));
  emitEvent('highlight-added', { slug, highlights });
  return highlights;
}

function removeHighlight(slug, highlightId) {
  let highlights = getHighlights(slug);
  highlights = highlights.filter(h => h.id !== highlightId);
  localStorage.setItem(`highlights-${slug}`, JSON.stringify(highlights));
  emitEvent('highlight-removed', { slug, highlights, highlightId });
  return highlights;
}

function getAllHighlightedSlugs() {
  const slugs = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith('highlights-')) {
      const slug = key.replace('highlights-', '');
      const highlights = getHighlights(slug);
      if (highlights.length > 0) {
        slugs.push(slug);
      }
    }
  }
  return slugs;
}

// Initialize on load
initState();

// Export the API
window.readplayState = {
  // Queue
  getQueue,
  getNowPlaying,
  getUpNext,
  addToQueue,
  removeFromQueue,
  reorderQueue,
  clearQueue,
  isInQueue,
  getQueuePosition,
  advanceQueue,
  previousInQueue,
  setNow,
  QUEUE_MAX,

  // Player
  setPlayerState,
  getPlayerState,

  // Settings
  updateSettings,
  getSettings,

  // Highlights
  getHighlights,
  saveHighlight,
  removeHighlight,
  getAllHighlightedSlugs,

  // Events
  on
};

} // end else guard
