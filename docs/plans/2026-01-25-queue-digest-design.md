# Queue & Digest Playback Design

## Overview

A unified queue system for consuming multiple articles via TTS audio, EPUB download, or Kindle delivery. Users curate a selection from their article list, then choose their preferred export format.

## Decisions

- **Playback type:** Live streaming (on-the-fly TTS, not pre-generated audio files)
- **Selection method:** Curated (user picks articles manually; tags for future enhancement)
- **UI pattern:** Slide-out queue drawer on the right side
- **Persistence:** localStorage (survives refresh, browser-local)
- **Article transitions:** Configurable (seamless with title announcement by default)

---

## UI Structure

### Queue Drawer

A slide-out drawer on the right side of the article list, triggered by a "Queue" button in the header.

**Header:** "Queue (3)" with item count, close button

**Article list:** Draggable items showing:
- Title
- Source domain
- Word count
- Remove button (×)
- Drag handle for reordering

**Action bar at bottom:**
- Play button (starts TTS digest)
- EPUB button (downloads combined EPUB)
- Kindle button (sends combined digest)
- Clear button

### Adding to Queue

Each article card in the main list gets a "+" button on hover. Clicking adds to queue with a brief animation. Already-queued items show a checkmark instead (toggle behavior - clicking removes).

### Queue Badge

Header "Queue" button shows count badge when items present. Pulses briefly when item added.

---

## Digest Playback

### Playback Mode

When user clicks Play, the drawer transforms into "now playing" mode:
- Current article highlighted in the queue list
- Progress indicator per article
- Play/Pause, Stop, Skip buttons replace the action bar
- Speed control (reuses existing TTS rate preference from localStorage)

### Article Transitions

**Seamless mode (default):** After each article ends:
1. 1.5 second pause
2. Speaks "Next: [Article Title]"
3. Starts article content

**Manual mode:** Stops after each article, user clicks to continue.

Toggle available via settings icon in the drawer.

### Navigation During Playback

- Click any queued article to jump to it
- Skip button advances to next article
- Stop ends playback but preserves queue position
- Closing drawer doesn't stop playback (audio continues, drawer can reopen)

### Reader Integration

Clicking an article title (not play action) opens it in the reader. Digest playback pauses. User can resume from the drawer.

---

## Data Model

### localStorage Structure

```js
{
  "sqrl-queue": {
    "items": ["article-slug-1", "article-slug-2", ...],
    "settings": {
      "autoAdvance": true,      // seamless vs manual
      "announceTitle": true     // speak "Next: Title" between articles
    }
  }
}
```

Only slugs stored - article metadata fetched fresh when queue renders.

### Edge Cases

| Scenario | Behavior |
|----------|----------|
| Deleted article in queue | Silently removed when queue loads |
| Empty queue + Play clicked | Button disabled when queue empty |
| Article already in queue | Checkmark shown, clicking removes (toggle) |
| Add/remove during playback | Takes effect immediately |
| Current article removed | Advances to next article |

---

## Implementation

### Files to Modify

- `public/index.html` - Queue drawer markup, queue button in header
- `public/app.js` - Queue state management, drag-drop, localStorage sync
- `public/styles.css` - Drawer animation, queue item styles, now-playing states

### New Files

- `public/queue-player.js` - Digest TTS logic (fetch articles, chain playback, transitions)

### API Changes

Minor backend addition: `POST /api/digest/epub` and `POST /api/digest/kindle` that accept a slug array in the request body, rather than using all unread articles.

Existing endpoints remain unchanged.

### Build Sequence

1. Queue drawer UI (static markup and styles)
2. Add-to-queue from article cards (+ button, toggle behavior)
3. localStorage persistence (save/load queue)
4. Drag-to-reorder (reorder items in queue)
5. Digest TTS playback (chain articles, transitions)
6. EPUB/Kindle integration (POST with slug array)

---

## Future Enhancements

- Tag-based auto-queue ("Play all articles tagged 'tech'")
- Pre-generated audio files for offline listening
- Cross-device sync via server-side queue storage
- Playback position memory (resume mid-article)
