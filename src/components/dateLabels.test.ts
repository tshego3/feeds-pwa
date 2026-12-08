import { describe, it, expect } from 'vitest';
import { relativeDate } from './dateLabels';

const now = new Date('2026-12-08T12:00:00Z');
const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();

describe('relativeDate', () => {
  it('shows minutes, hours and days for recent dates', () => {
    expect(relativeDate(ago(20_000), now)).toBe('Just now');
    expect(relativeDate(ago(5 * 60_000), now)).toBe('5m ago');
    expect(relativeDate(ago(3 * 3_600_000), now)).toBe('3h ago');
    expect(relativeDate(ago(2 * 86_400_000), now)).toBe('2d ago');
  });

  it('shows a calendar date after a week, with the year only for other years', () => {
    expect(relativeDate('2026-11-20T12:00:00Z', now)).toBe('Nov 20');
    expect(relativeDate('2025-11-20T12:00:00Z', now)).toBe('Nov 20, 2025');
  });

  it('handles missing and unparseable dates', () => {
    expect(relativeDate(undefined, now)).toBe('');
    expect(relativeDate('not a date', now)).toBe('not a date');
  });
});
