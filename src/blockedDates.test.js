import { describe, expect, it } from 'vitest';
import { blockPayload, blockedCellLabel, findBlock, formatBlockRange, isoDay, validateBlockForm } from './blockedDates.js';

const today = '2027-03-10';

describe('validateBlockForm', () => {
  it('accepts a valid future range', () => {
    expect(validateBlockForm({ startDate: '2027-03-12', endDate: '2027-03-14' }, today)).toBe('');
    expect(validateBlockForm({ startDate: '2027-03-09', endDate: '2027-03-10' }, today)).toBe('');
  });

  it('rejects missing, reversed, past and overlong ranges', () => {
    expect(validateBlockForm({ startDate: '', endDate: '2027-03-14' }, today)).toMatch(/start and end/);
    expect(validateBlockForm({ startDate: '2027-03-14', endDate: '2027-03-12' }, today)).toMatch(/on or after/);
    expect(validateBlockForm({ startDate: '2027-03-01', endDate: '2027-03-09' }, today)).toMatch(/past/);
    expect(validateBlockForm({ startDate: '2027-03-11', endDate: '2028-03-11' }, today)).toMatch(/366/);
    expect(validateBlockForm({ startDate: '2027-03-11', endDate: '2027-03-12', roomType: 'x' }, today)).toMatch(/Room type/);
  });
});

describe('blockPayload', () => {
  it('trims fields and sends null for blanks', () => {
    expect(blockPayload({ startDate: '2027-03-12', endDate: '2027-03-12', roomType: '  ', reason: ' Works ' }))
      .toEqual({ startDate: '2027-03-12', endDate: '2027-03-12', roomType: null, reason: 'Works' });
  });
});

describe('findBlock', () => {
  const blocks = [
    { id: 'room', roomType: 'Deluxe', startDate: '2027-03-12', endDate: '2027-03-12', reason: null },
    { id: 'whole', roomType: null, startDate: '2027-03-14', endDate: '2027-03-15', reason: 'Renovation' },
  ];

  it('matches whole-property blocks for any room type and room blocks case-insensitively', () => {
    expect(findBlock(blocks, '2027-03-15', 'Standard')?.id).toBe('whole');
    expect(findBlock(blocks, '2027-03-12', ' deluxe ')?.id).toBe('room');
    expect(findBlock(blocks, '2027-03-12', 'Standard')).toBeNull();
    expect(findBlock(blocks, '2027-03-13', 'Deluxe')).toBeNull();
  });

  it('describes blocked cells', () => {
    expect(formatBlockRange(blocks[0])).toBe('2027-03-12');
    expect(blockedCellLabel(blocks[1])).toBe('Blocked (stop-sell) for all rooms, 2027-03-14 to 2027-03-15: Renovation. 0 rooms available.');
  });
});

describe('isoDay', () => {
  it('offsets from a fixed time in UTC days', () => {
    expect(isoDay(1, Date.parse('2027-03-10T12:00:00Z'))).toBe('2027-03-11');
  });
});
