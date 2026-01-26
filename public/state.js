// Centralized State Management for sqrl
// Handles queue, player state, highlights with cross-tab sync via BroadcastChannel

// Guard against multiple loads
if (window.sqrlState) {
  console.log('state.js already loaded');
} else {

const STORAGE_KEY = 'sqrl-state';
const QUEUE_MAX = 7;
const CHANNEL_NAME = 'sqrl-state-sync';

// Broadcast channel for cross-tab sync
let broadcastChannel = null;
if (typeof BroadcastChannel !== 'undefined') {
  broadcastChannel = new BroadcastChannel(CHANNEL_NAME);
}

// State shape
const sqrlState = {
  queue: [],              // max 7 slugs
  playerState: 'idle',    // idle | playing | paused
  currentSlug: null,      // queue[0] when playing
  focusMode: false,       // sidebar hidden in reader view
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
      sqrlState.queue = Array.isArray(data.queue) ? data.queue.slice(0, QUEUE_MAX) : [];
      sqrlState.settings = { ...sqrlState.settings, ...data.settings };
      sqrlState.focusMode = data.focusMode || false;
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
    queue: sqrlState.queue,
    settings: sqrlState.settings,
    focusMode: sqrlState.focusMode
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
      sqrlState.queue = payload.queue;
      emitEvent('queue-changed', { queue: sqrlState.queue });
      break;
    case 'player-state-changed':
      sqrlState.playerState = payload.state;
      sqrlState.currentSlug = payload.currentSlug;
      emitEvent('player-changed', { state: sqrlState.playerState, currentSlug: sqrlState.currentSlug });
      break;
    case 'settings-updated':
      sqrlState.settings = { ...sqrlState.settings, ...payload };
      emitEvent('settings-changed', { settings: sqrlState.settings });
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
  return [...sqrlState.queue];
}

function getNowPlaying() {
  return sqrlState.queue[0] || null;
}

function getUpNext() {
  return sqrlState.queue.slice(1);
}

function addToQueue(slug) {
  if (sqrlState.queue.includes(slug)) {
    return { success: false, reason: 'already-in-queue' };
  }
  if (sqrlState.queue.length >= QUEUE_MAX) {
    return { success: false, reason: 'queue-full' };
  }

  sqrlState.queue.push(slug);
  saveState();
  broadcast('queue-updated', { queue: sqrlState.queue });
  emitEvent('queue-changed', { queue: sqrlState.queue, added: slug });
  return { success: true };
}

function removeFromQueue(slug) {
  const index = sqrlState.queue.indexOf(slug);
  if (index === -1) {
    return { success: false, reason: 'not-in-queue' };
  }

  sqrlState.queue.splice(index, 1);
  saveState();
  broadcast('queue-updated', { queue: sqrlState.queue });
  emitEvent('queue-changed', { queue: sqrlState.queue, removed: slug });
  return { success: true };
}

function reorderQueue(fromIndex, toIndex) {
  if (fromIndex < 0 || fromIndex >= sqrlState.queue.length ||
      toIndex < 0 || toIndex >= sqrlState.queue.length) {
    return { success: false, reason: 'invalid-index' };
  }

  const [item] = sqrlState.queue.splice(fromIndex, 1);
  sqrlState.queue.splice(toIndex, 0, item);
  saveState();
  broadcast('queue-updated', { queue: sqrlState.queue });
  emitEvent('queue-changed', { queue: sqrlState.queue, reordered: true });
  return { success: true };
}

function clearQueue() {
  sqrlState.queue = [];
  saveState();
  broadcast('queue-updated', { queue: sqrlState.queue });
  emitEvent('queue-changed', { queue: sqrlState.queue, cleared: true });
}

function isInQueue(slug) {
  return sqrlState.queue.includes(slug);
}

function getQueuePosition(slug) {
  return sqrlState.queue.indexOf(slug);
}

// Player state operations
function setPlayerState(state, currentSlug = null) {
  sqrlState.playerState = state;
  sqrlState.currentSlug = currentSlug;
  broadcast('player-state-changed', { state, currentSlug });
  emitEvent('player-changed', { state, currentSlug });
}

function getPlayerState() {
  return {
    state: sqrlState.playerState,
    currentSlug: sqrlState.currentSlug
  };
}

// Advance to next in queue (when current article is finished)
function advanceQueue() {
  if (sqrlState.queue.length > 0) {
    const finished = sqrlState.queue.shift();
    saveState();
    broadcast('queue-updated', { queue: sqrlState.queue });
    emitEvent('queue-changed', { queue: sqrlState.queue, advanced: finished });
    return { success: true, finished, next: sqrlState.queue[0] || null };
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
  const currentNow = sqrlState.queue[0];

  // Already Now? Do nothing
  if (currentNow === slug) {
    return { success: true, alreadyNow: true };
  }

  // Check if slug is in the queue
  const existingIndex = sqrlState.queue.indexOf(slug);

  if (existingIndex > 0) {
    // Slug is in Up Next - remove it from current position
    sqrlState.queue.splice(existingIndex, 1);
  }

  // Handle previous Now
  let previousNow = null;
  if (currentNow && !preservePreviousNow) {
    // Remove previous Now (it goes back to Later)
    previousNow = sqrlState.queue.shift();
  }

  // Insert new slug at front
  sqrlState.queue.unshift(slug);

  // Enforce max queue size
  while (sqrlState.queue.length > QUEUE_MAX) {
    sqrlState.queue.pop();
  }

  saveState();
  broadcast('queue-updated', { queue: sqrlState.queue });
  emitEvent('queue-changed', {
    queue: sqrlState.queue,
    nowChanged: true,
    newNow: slug,
    previousNow
  });

  return { success: true, previousNow, newNow: slug };
}

// Go back in queue (re-insert at front)
function previousInQueue(slug) {
  // Insert the previous slug back at the front
  sqrlState.queue.unshift(slug);
  if (sqrlState.queue.length > QUEUE_MAX) {
    sqrlState.queue.pop();
  }
  saveState();
  broadcast('queue-updated', { queue: sqrlState.queue });
  emitEvent('queue-changed', { queue: sqrlState.queue });
  return { success: true };
}

// Settings operations
function updateSettings(updates) {
  sqrlState.settings = { ...sqrlState.settings, ...updates };
  saveState();
  broadcast('settings-updated', updates);
  emitEvent('settings-changed', { settings: sqrlState.settings });
}

function getSettings() {
  return { ...sqrlState.settings };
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

// Focus mode operations
function setFocusMode(enabled) {
  sqrlState.focusMode = enabled;
  saveState();
  emitEvent('focus-mode-changed', { focusMode: enabled });
}

function getFocusMode() {
  return sqrlState.focusMode;
}

function toggleFocusMode() {
  setFocusMode(!sqrlState.focusMode);
  return sqrlState.focusMode;
}

// Initialize on load
initState();

// Export the API
window.sqrlState = {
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

  // Focus mode
  setFocusMode,
  getFocusMode,
  toggleFocusMode,

  // Events
  on
};

} // end else guard
