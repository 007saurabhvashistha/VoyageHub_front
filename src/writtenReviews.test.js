import { describe, expect, it } from 'vitest';
import { editDaysLeft, reviewStatusClass, reviewStatusLabel, reviewTextError } from './writtenReviews.js';

const limits = { min: 20, max: 60 };

describe('reviewTextError', () => {
  it('accepts text within the limits', () => {
    expect(reviewTextError('Great guides and smooth transfers.', limits)).toBe('');
  });

  it('enforces minimum and maximum length on trimmed text', () => {
    expect(reviewTextError('   too short      ', limits)).toMatch(/at least 20/);
    expect(reviewTextError('x'.repeat(61), limits)).toMatch(/under 60/);
  });

  it('blocks emails, links and phone numbers', () => {
    expect(reviewTextError('Write to me at agent@example.com today', limits)).toMatch(/Remove/);
    expect(reviewTextError('See www.example.com for my offers', limits)).toMatch(/Remove/);
    expect(reviewTextError('Call +91 98765 43210 for a better deal', limits)).toMatch(/Remove/);
  });
});

describe('editDaysLeft', () => {
  const now = new Date('2026-12-25T00:00:00Z');

  it('rounds partial days up and stops at zero', () => {
    expect(editDaysLeft('2026-12-26T12:00:00Z', now)).toBe(2);
    expect(editDaysLeft('2026-12-24T00:00:00Z', now)).toBe(0);
    expect(editDaysLeft(null, now)).toBe(0);
  });
});

describe('review status display', () => {
  it('maps statuses to labels and pill classes', () => {
    expect(reviewStatusLabel('pending')).toBe('Waiting for moderation');
    expect(reviewStatusClass('published')).toBe('open');
    expect(reviewStatusClass('rejected')).toBe('cancelled');
    expect(reviewStatusClass('pending')).toBe('draft');
  });
});
