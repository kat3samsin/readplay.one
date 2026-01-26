# ReadPlay.one

**Spotify for reading**

A self-hosted read-later application with Obsidian-compatible markdown storage. Save articles from the web, organize them into folders, and read them later with a distraction-free reader. Export to EPUB or send directly to your Kindle.

## Features

- **Save articles** via bookmarklet or Chrome extension
- **Obsidian-compatible** - Articles stored as markdown files with YAML frontmatter
- **Folder organization** - Inbox, Read, Archived
- **Rich reader** - Text-to-speech, font customization, automatic table of contents, text highlighting
- **Reading progress** - Pick up where you left off. Progress bars and percentages shown in article list, position restored on reopen
- **Queue & podcast mode** - Add articles to a queue and listen to them back-to-back like a podcast. Drag to reorder, auto-advances between articles
- **EPUB export** - Download individual articles or all unread as a digest
- **Kindle delivery** - Send articles directly to your Kindle via email
- **7 themes** - Default, Claude Code, One Dark, Dracula, GitHub Dark, Monokai, Nord
- **Search and filter** - Find articles by title, author, or content

## Installation

```bash
git clone https://github.com/kat3samsin/readplay.one.git
cd readplay.one
npm install
```

## Usage

### Start the server

```bash
npm start        # Production
npm run dev      # Development with auto-reload
```

The app runs at `http://localhost:3000` by default.

### Save articles

**Bookmarklet**: Visit the app, click "Bookmarklet" in the sidebar, and drag the link to your bookmarks bar. Click it on any page to save.

**Chrome Extension**: Load the `extension/` folder as an unpacked extension in Chrome. Click the extension icon on any page to save.

### Read articles

Click any article in the list to open the reader. Features include:

- Font size, family, and line width controls
- Text-to-speech with voice selection and speed control
- Automatic table of contents from headings
- Text highlighting (persisted locally)
- Reading progress tracking - your scroll and TTS position are saved automatically
- Mark as read/unread

### Queue & Podcast Mode

Build a playlist of articles and listen hands-free:

1. Hover over any article and click the **+** button to add it to your queue
2. Click the **Queue** button in the header to open the queue drawer
3. Drag articles to reorder, or remove with the **×** button
4. Click **Play** to start podcast-style TTS playback
5. Articles auto-advance with a spoken title announcement between each

You can also export your queue as EPUB or send to Kindle from the queue drawer.

### Export

- Click the download icon on any article to get an EPUB
- Use "Download Digest" to export all unread articles as a single EPUB
- Configure Kindle settings to send articles directly to your device

## Configuration

Create a `.env` file in the project root:

```env
PORT=3000
READING_LIST_PATH=./reading-list

# Kindle delivery (optional)
KINDLE_EMAIL=your-kindle@kindle.com
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password
SENDER_EMAIL=your-email@gmail.com
```

For Gmail, you'll need to use an [App Password](https://support.google.com/accounts/answer/185833).

## Storage

Articles are stored as markdown files at `./reading-list/{folder}/{slug}.md`. Each file has YAML frontmatter with metadata:

```yaml
---
title: Article Title
url: https://example.com/article
author: Author Name
savedAt: 2024-01-15T10:30:00.000Z
isRead: false
wordCount: 1500
folder: inbox
---
Article content in markdown...
```

This format is compatible with Obsidian and other markdown-based note-taking apps.

## API

| Method | Endpoint                     | Description                 |
| ------ | ---------------------------- | --------------------------- |
| GET    | `/api/articles`              | List all articles           |
| POST   | `/api/articles`              | Save new article            |
| GET    | `/api/articles/:slug`        | Get article content         |
| PATCH  | `/api/articles/:slug`        | Update article              |
| DELETE | `/api/articles/:slug`        | Delete article              |
| GET    | `/api/articles/:slug/epub`   | Download as EPUB            |
| POST   | `/api/articles/:slug/kindle` | Send to Kindle              |
| GET    | `/api/folders`               | List folders                |
| POST   | `/api/folders`               | Create folder               |
| GET    | `/api/digest/epub`           | Download all unread as EPUB |
| POST   | `/api/digest/epub`           | Download queued articles as EPUB (body: `{slugs: [...]}`) |
| POST   | `/api/digest/kindle`         | Send all unread to Kindle   |
| POST   | `/api/digest/kindle/curated` | Send queued articles to Kindle (body: `{slugs: [...]}`) |

## License

MIT
