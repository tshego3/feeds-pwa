import { describe, it, expect } from 'vitest';
import { markBlockBreaks, normalizeParagraphs, toParagraphs } from './htmlText';

const toText = (html: string) => normalizeParagraphs(markBlockBreaks(html).replace(/<[^>]*>/g, ' '));

describe('feed HTML to text', () => {
  it('keeps adjacent block elements apart', () => {
    expect(toText('<div>Summary</div><div>Seventh Heaven</div>')).toBe('Summary\n\nSeventh Heaven');
  });

  it('turns <br> into a line break and list items into paragraphs', () => {
    expect(toText('One<br/>Two<ul><li>A</li><li>B</li></ul>')).toBe('One\nTwo\n\nA\n\nB');
  });

  it('collapses spaces and extra blank lines, and trims', () => {
    expect(normalizeParagraphs('  a   b \n\n\n\n c  ')).toBe('a b\n\nc');
  });

  it('splits text into paragraphs', () => {
    expect(toParagraphs('First\n\nSecond\nline\n\n\nThird')).toEqual(['First', 'Second\nline', 'Third']);
  });
});
