import TurndownService from 'turndown';
import { marked } from 'marked';

const turndown = new TurndownService({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced',
  bulletListMarker: '-'
});

// Handle WordPress/P2 code blocks with line numbers
turndown.addRule('wpCodeBlock', {
  filter: function(node: HTMLElement): boolean {
    // Match pre elements inside code blocks or with code children
    return (
      node.nodeName === 'PRE' ||
      (node.nodeName === 'DIV' && node.classList &&
       (node.classList.contains('wp-block-code') ||
        node.classList.contains('code-block') ||
        node.classList.contains('syntaxhighlighter')))
    );
  },
  replacement: function(_content: string, node: HTMLElement): string {
    // Try to get just the code content, stripping line numbers
    let code = '';

    // Check for code element inside
    const codeEl = node.querySelector('code');
    if (codeEl) {
      code = codeEl.textContent || '';
    } else {
      // Get text content, trying to filter out line numbers
      const lines = (node.textContent || '').split('\n');
      const filteredLines = lines.filter(line => {
        // Skip lines that are just numbers (line numbers)
        return !/^\s*\d+\s*$/.test(line);
      });
      code = filteredLines.join('\n');
    }

    // Clean up the code
    code = code.trim();

    // Detect language from class
    let lang = '';
    const classes = node.className || '';
    const langMatch = classes.match(/language-(\w+)|lang-(\w+)|(\w+)-code/);
    if (langMatch) {
      lang = langMatch[1] || langMatch[2] || langMatch[3] || '';
    }

    return `\n\n\`\`\`${lang}\n${code}\n\`\`\`\n\n`;
  }
});

// Handle table-based code blocks (common in syntax highlighters)
turndown.addRule('tableCodeBlock', {
  filter: function(node: HTMLElement): boolean {
    if (node.nodeName !== 'TABLE') return false;
    // Check if it looks like a code table (has line numbers column)
    const text = node.textContent || '';
    const hasLineNumbers = /^\s*1\s*\n\s*2\s*\n\s*3/m.test(text);
    return hasLineNumbers;
  },
  replacement: function(_content: string, node: HTMLElement): string {
    // Find the code cell (usually the second td in each row)
    const codeLines: string[] = [];
    const rows = node.querySelectorAll('tr');
    rows.forEach(row => {
      const cells = row.querySelectorAll('td');
      if (cells.length >= 2) {
        // Second cell usually has code
        codeLines.push(cells[1].textContent || '');
      } else if (cells.length === 1) {
        // Single cell - check if it's code, not line number
        const text = cells[0].textContent || '';
        if (!/^\s*\d+\s*$/.test(text)) {
          codeLines.push(text);
        }
      }
    });

    const code = codeLines.join('\n').trim();
    return code ? `\n\n\`\`\`\n${code}\n\`\`\`\n\n` : '';
  }
});

// Keep figure elements with images
turndown.addRule('figure', {
  filter: 'figure',
  replacement: function(_content: string, node: HTMLElement): string {
    const img = node.querySelector('img');
    const figcaption = node.querySelector('figcaption');
    if (img) {
      const alt = img.alt || '';
      const src = img.src || '';
      const caption = figcaption ? figcaption.textContent : '';
      return caption
        ? `\n\n![${alt}](${src})\n*${caption}*\n\n`
        : `\n\n![${alt}](${src})\n\n`;
    }
    return _content;
  }
});

export function htmlToMarkdown(html: string): string {
  let md = turndown.turndown(html);

  // Clean up over-escaped characters
  md = md
    .replace(/\\([.!#()\[\]])/g, '$1')  // Remove unnecessary escapes
    .replace(/\\_/g, '_');               // Fix escaped underscores

  // Fix P2/WordPress code blocks with separated line numbers
  // Pattern: line numbers on their own lines followed by inline code
  md = md.replace(
    /(?:^|\n)(\d+)\n+(?=\d+\n|\`[^\n]+\`)/gm,
    '' // Remove standalone line numbers before code
  );

  // Merge consecutive inline code on separate lines into a code block
  md = md.replace(
    /((?:`[^`]+`\s*)+(?:`[^`]+`\s*\n)+)/g,
    (match) => {
      // Extract code from inline backticks
      const codeLines = match
        .split('\n')
        .map(line => {
          // Remove backticks and join inline codes on same line
          return line.replace(/`([^`]*)`/g, '$1').trim();
        })
        .filter(line => line.length > 0);

      if (codeLines.length > 1) {
        return '\n```\n' + codeLines.join('\n') + '\n```\n';
      }
      return match;
    }
  );

  // Clean up any remaining standalone line numbers
  md = md.replace(/\n\d+\n\n(?=\d+\n|```)/g, '\n');

  return md;
}

export function markdownToHtml(markdown: string): string {
  return marked.parse(markdown, { async: false }) as string;
}
