// Pure helpers for hotel "Block dates" (stop-sell ranges). Dates are YYYY-MM-DD strings; ranges are inclusive.

export const MAX_BLOCK_SPAN_DAYS = 366;
const DAY_MS = 86400000;

export const isoDay = (offsetDays = 0, now = Date.now()) => new Date(now + offsetDays * DAY_MS).toISOString().slice(0, 10);

const daysBetween = (from, to) => (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS;

/** Returns an error message for the block form, or '' when it can be submitted. */
export function validateBlockForm({ startDate, endDate, roomType = '', reason = '' }, today = isoDay()) {
  if (!startDate || !endDate) return 'Choose a start and end date.';
  if (endDate < startDate) return 'End date must be on or after the start date.';
  if (endDate < today) return 'Blocked dates cannot end in the past.';
  if (daysBetween(startDate, endDate) >= MAX_BLOCK_SPAN_DAYS) return `A block can cover at most ${MAX_BLOCK_SPAN_DAYS} days.`;
  if (roomType.trim().length === 1 || roomType.trim().length > 120) return 'Room type must be 2 to 120 characters.';
  if (reason.trim().length > 200) return 'Reason must be 200 characters or fewer.';
  return '';
}

/** API payload for a block form: empty room type means the whole property. */
export function blockPayload({ startDate, endDate, roomType = '', reason = '' }) {
  return { startDate, endDate, roomType: roomType.trim() || null, reason: reason.trim() || null };
}

/** The first block covering a date for a room type (a block without a room type covers every type). */
export function findBlock(blocks, date, roomType) {
  const type = String(roomType ?? '').trim().toLowerCase();
  return blocks.find((block) => block.startDate <= date && date <= block.endDate
    && (block.roomType == null || block.roomType.toLowerCase() === type)) ?? null;
}

export function formatBlockRange({ startDate, endDate }) {
  return startDate === endDate ? startDate : `${startDate} to ${endDate}`;
}

/** Accessible description of a blocked inventory cell. */
export function blockedCellLabel(block) {
  const scope = block.roomType ? `${block.roomType} rooms` : 'all rooms';
  return `Blocked (stop-sell) for ${scope}, ${formatBlockRange(block)}${block.reason ? `: ${block.reason}` : ''}. 0 rooms available.`;
}
