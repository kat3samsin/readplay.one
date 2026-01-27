# Focus UI Redesign

## Overview

Reader view layout with manual focus mode toggle and unified sidecar zone.

## Layout Structure

```
┌─────────────────────────────────────────────────────────┐
│ ┌──────────┐ ┌─────────────────────┐ ┌───────────────┐ │
│ │ Sidebar  │ │   Article Column    │ │   Sidecar     │ │
│ │  280px   │ │   max-width: 720px  │ │   ~320px      │ │
│ │  fixed   │ │   centered          │ │   overlay     │ │
│ └──────────┘ └─────────────────────┘ └───────────────┘ │
├─────────────────────────────────────────────────────────┤
│                    Player Bar (fixed)                   │
└─────────────────────────────────────────────────────────┘
```

### Default Mode
- Sidebar visible (280px fixed left)
- Article centered in remaining space with max-width
- Sidecar overlays from right when invoked
- Player bar always visible

### Focus Mode (user-triggered)
- Sidebar hidden (slides left)
- Article recenters in full viewport (respects max-width)
- Sidecar overlay-only
- Player bar remains

## Reader Header

No back button. Controls right-aligned:

```
┌─────────────────────────────────────────────────────────────┐
│    Article Title (muted)      [Aa] [TOC] [☰] [★] [⋯] [Focus]│
└─────────────────────────────────────────────────────────────┘
```

| Button | Action |
|--------|--------|
| Aa | Text options popover (size, font, width, spacing) |
| TOC | Toggle table of contents panel |
| ☰ | Toggle Up Next panel |
| ★ | Toggle Highlights panel |
| ⋯ | Overflow menu (download, share, etc.) |
| Focus | Toggle focus mode (hide/show sidebar) |

## Sidecar Zone

Right side overlay (~320px). Three panels share this space - **only one visible at a time**:

1. **TOC** - Article heading structure
2. **Up Next** - Reading queue
3. **Highlights** - Saved highlights for current article

### Mutual Exclusion Rule
Opening any panel closes any other. Clicking the same button closes the panel.

### Dismissal
- Click button again
- Click outside panel
- Press Escape

### Active State
Active button shows visual indicator (accent color, filled icon).

## TOC Styling

Subdued scaffolding, not content:
- Muted text color (--color-text-secondary)
- Smaller font (~13px)
- Minimal vertical padding
- Headings only, no descriptions
- Low visual weight

## Article Title Styling

Reduce poster-like feel, faster entry into content:
- Font size reduced ~8%
- Max-width narrower than body text
- Tighter line-height for multi-line
- Less vertical padding above/below

## State Management

### Tracked State
- `focusMode`: boolean - sidebar visibility
- `activeSidecarPanel`: null | 'toc' | 'upnext' | 'highlights'

### Persistence
- `focusMode` → localStorage (persists across sessions)
- `activeSidecarPanel` → not persisted (fresh each read)

## Transitions

- Sidebar: slide left, ~200ms ease
- Sidecar panels: slide in from right, ~200ms ease
- Article recenters smoothly when sidebar state changes

## Implementation Notes

1. Add `.focus-mode` class to `.app` container when focus mode active
2. Sidebar hides via `transform: translateX(-100%)`
3. Article container uses flexbox centering, adapts automatically
4. Sidecar uses `position: fixed`, slides from right edge
5. State changes dispatch custom events for component coordination
