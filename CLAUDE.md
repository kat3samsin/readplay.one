# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

ReadPlay.one is a self-hosted read-later application with Obsidian-compatible markdown storage. Users can save web articles via bookmarklet or Chrome extension, organize them into folders, read them with a rich reader experience, and export to EPUB or send to Kindle.

## Commands

```bash
pnpm build       # Compile TypeScript to dist/
pnpm start       # Run compiled server (port 3000)
pnpm dev         # Compile + watch with auto-reload
pnpm dev:ts      # Run directly with tsx (no compile step)
pnpm typecheck   # Type-check without emitting
```

No test framework currently configured.

## Architecture

**Backend** (Node.js/Express, TypeScript, ES Modules):
- `src/index.ts` - Express app setup, middleware, route mounting
- `src/routes/api.ts` - REST API for articles, folders, digest operations
- `src/routes/pages.ts` - Bookmarklet script serving
- `src/types.ts` - Shared TypeScript interfaces (Article, ArticleMetadata, Folder)
- `src/services/` - Core business logic:
  - `storage.ts` - File-based storage using markdown with YAML frontmatter
  - `extractor.ts` - Article extraction via Mozilla Readability + JSDOM
  - `markdown.ts` - HTML→Markdown conversion with custom Turndown rules
  - `epub.ts` - EPUB generation (single articles and digests)
  - `kindle.ts` - Email delivery via Nodemailer

**Frontend** (Vanilla JS, no framework):
- `public/index.html` + `app.js` - Article list, folder navigation, search/filter, queue management
- `public/reader.html` + `reader.js` - Reader with TTS, font controls, highlights, TOC
- `public/queue-player.js` - Queue TTS playback engine (podcast mode with auto-advance)
- `public/styles.css` - Theme system with CSS custom properties (7 themes)

**Browser Extension** (`extension/`):
- Manifest v3 Chrome extension
- Communicates with backend at `http://localhost:3000` (hardcoded in `background.js`)

## Storage Model

Articles stored as markdown files at `./reading-list/{folder}/{slug}.md`:
- Default folders: inbox, read, archived
- Slug format: URL-safe title (50 chars) + base36 timestamp
- YAML frontmatter contains: title, url, author, saved date, read status, word count, folder

## API Endpoints

- `GET/POST /api/articles` - List or save articles
- `GET/PATCH/DELETE /api/articles/:slug` - Single article operations
- `GET /api/articles/:slug/epub` - Download as EPUB
- `POST /api/articles/:slug/kindle` - Send to Kindle
- `GET/POST /api/folders` - Folder operations
- `GET /api/digest/epub` - All unread as EPUB
- `POST /api/digest/epub` - Curated digest (body: `{slugs: [...]}`)
- `POST /api/digest/kindle` - Send all unread to Kindle
- `POST /api/digest/kindle/curated` - Send curated queue to Kindle (body: `{slugs: [...]}`)

## Environment Variables

Configure via `.env`:
- `PORT` - Server port (default 3000)
- `READING_LIST_PATH` - Storage directory (default ./reading-list)
- `KINDLE_EMAIL`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SENDER_EMAIL` - Kindle delivery config
