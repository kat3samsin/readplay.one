# sqrl

**S**imple **Q**ueue, **R**ead **L**ater

A self-hosted read-later application with Obsidian-compatible markdown storage. Save articles from the web, organize them into folders, and read them later with a distraction-free reader. Export to EPUB or send directly to your Kindle.

## Features

- **Save articles** via bookmarklet or Chrome extension
- **Obsidian-compatible** - Articles stored as markdown files with YAML frontmatter
- **Folder organization** - Inbox, Later Pile, Archive, Read (plus custom folders)
- **Rich reader** - Text-to-speech, font customization, automatic table of contents, text highlighting
- **EPUB export** - Download individual articles or all unread as a digest
- **Kindle delivery** - Send articles directly to your Kindle via email
- **7 themes** - Default, Claude Code, One Dark, Dracula, GitHub Dark, Monokai, Nord
- **Search and filter** - Find articles by title, author, or content

## Installation

```bash
git clone https://github.com/yourusername/sqrl.git
cd sqrl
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
- Text-to-speech with voice selection
- Automatic table of contents from headings
- Text highlighting (persisted locally)
- Mark as read/unread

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

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/articles` | List all articles |
| POST | `/api/articles` | Save new article |
| GET | `/api/articles/:slug` | Get article content |
| PATCH | `/api/articles/:slug` | Update article |
| DELETE | `/api/articles/:slug` | Delete article |
| GET | `/api/articles/:slug/epub` | Download as EPUB |
| POST | `/api/articles/:slug/kindle` | Send to Kindle |
| GET | `/api/folders` | List folders |
| POST | `/api/folders` | Create folder |
| GET | `/api/digest/epub` | Download all unread as EPUB |
| POST | `/api/digest/kindle` | Send all unread to Kindle |

## License

MIT
