# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

readlatr is a self-hosted read-later application with Obsidian-compatible markdown storage. Users can save web articles via bookmarklet or Chrome extension, organize them into folders, read them with a rich reader experience, and export to EPUB or send to Kindle.

## Commands

```bash
npm start        # Run production server (port 3000)
npm run dev      # Run with auto-reload (node --watch)
```

No build step required. No test framework currently configured.

## Architecture

**Backend** (Node.js/Express, ES Modules):
- `src/index.js` - Express app setup, middleware, route mounting
- `src/routes/api.js` - REST API for articles, folders, digest operations
- `src/routes/pages.js` - Bookmarklet script serving
- `src/services/` - Core business logic:
  - `storage.js` - File-based storage using markdown with YAML frontmatter
  - `extractor.js` - Article extraction via Mozilla Readability + JSDOM
  - `markdown.js` - HTML→Markdown conversion with custom Turndown rules
  - `epub.js` - EPUB generation (single articles and digests)
  - `kindle.js` - Email delivery via Nodemailer

**Frontend** (Vanilla JS, no framework):
- `public/index.html` + `app.js` - Article list, folder navigation, search/filter
- `public/reader.html` + `reader.js` - Reader with TTS, font controls, highlights, TOC
- `public/styles.css` - Theme system with CSS custom properties (7 themes)

**Browser Extension** (`extension/`):
- Manifest v3 Chrome extension
- Communicates with backend at `http://localhost:3000` (hardcoded in `background.js`)

## Storage Model

Articles stored as markdown files at `./reading-list/{folder}/{slug}.md`:
- Default folders: inbox, later pile, archive, read
- Slug format: URL-safe title (50 chars) + base36 timestamp
- YAML frontmatter contains: title, url, author, saved date, read status, word count, folder

## API Endpoints

- `GET/POST /api/articles` - List or save articles
- `GET/PATCH/DELETE /api/articles/:slug` - Single article operations
- `GET /api/articles/:slug/epub` - Download as EPUB
- `POST /api/articles/:slug/kindle` - Send to Kindle
- `GET/POST /api/folders` - Folder operations
- `GET /api/digest/epub` - All unread as EPUB
- `POST /api/digest/kindle` - Send all unread to Kindle

## Environment Variables

Configure via `.env`:
- `PORT` - Server port (default 3000)
- `READING_LIST_PATH` - Storage directory (default ./reading-list)
- `KINDLE_EMAIL`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SENDER_EMAIL` - Kindle delivery config
