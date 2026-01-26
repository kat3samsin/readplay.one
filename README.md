# ReadPlay.one

**Spotify for reading.**

ReadPlay is a web app that turns articles into a queue-based reading and listening experience.
Articles behave like tracks: play one now, queue others, and continue reading or listening while navigating the app.

The goal is momentum, not collection.

## Core Idea

- One active article at a time (Now Playing)
- A short-term reading queue (Up Next)
- Long-term storage (Library)
- Optional text-to-speech
- Persistent playback across navigation (SPA)

ReadPlay is reader-first and intentionally anti-distraction.

## Mental Model

| Spotify     | ReadPlay        |
| ----------- | --------------- |
| Track       | Article         |
| Now Playing | Reader          |
| Queue       | Up Next         |
| Library     | Saved articles  |
| Lyrics      | Highlights      |

This mapping drives the UX and architecture.

## Main Surfaces

### Now Playing

- Single active article
- Focused reader view
- Reading or text-to-speech

### Up Next

- Ordered reading queue
- Reorder or remove items
- Selecting an item makes it Now Playing

### Library

- All saved articles
- Search and filters
- Primary action: Add to Up Next
- No playback implied

### Highlights

- In-article highlights
- Can open as a sidecar or page

## Behavior Rules

- Opening from Up Next → becomes Now Playing
- Opening from Library → adds to Up Next
- Finishing an article → auto-advance (configurable)
- Playback state is global and persistent
- Sidecars never shift or recenter the article

## UX Principles

- Reader-first
- One primary surface at a time
- Sidebars are navigation, not state
- Layout stability over flexibility
- Calm, opinionated defaults

## Installation

```bash
git clone https://github.com/kat3samsin/readplay.one.git
cd readplay.one
npm install
npm run dev
```

## Roadmap

- Mobile layouts
- Keyboard shortcuts
- Resume semantics
- Improved discovery
- Offline support

## License

MIT
