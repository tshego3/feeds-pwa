// Plain text from feed HTML that keeps paragraph breaks. Block elements
// (paragraphs, divs, list items, headings) become blank lines, so
// "<div>Summary</div><div>Seventh Heaven</div>" reads as two paragraphs
// instead of "SummarySeventh Heaven". Pure: shared by the DOM parser and
// the service-worker parser.

export const BLOCK_TAGS = [
  'address', 'article', 'aside', 'blockquote', 'dd', 'div', 'dl', 'dt', 'figcaption',
  'figure', 'footer', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'li', 'ol',
  'p', 'pre', 'section', 'table', 'tr', 'ul',
] as const;

const BLOCK_TAG_REGEX = new RegExp(`</?(?:${BLOCK_TAGS.join('|')})(?:\\s[^>]*)?/?>`, 'gi');
const BREAK_REGEX = /<br\s*\/?>/gi;

// Marks block and line breaks in raw HTML with newlines; other tags are left
// for the caller to strip (regex or DOM).
export function markBlockBreaks(html: string): string {
  return html.replace(BREAK_REGEX, '\n').replace(BLOCK_TAG_REGEX, '\n\n');
}

// Collapses runs of spaces inside lines and keeps at most one blank line
// between paragraphs.
export function normalizeParagraphs(text: string): string {
  return text
    .split('\n')
    .map((line) => line.replace(/[ \t\f\v\u00A0]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Splits normalized text into paragraphs for rendering.
export function toParagraphs(text: string): string[] {
  return text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
}
