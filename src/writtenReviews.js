// Pure helpers for public written reviews. The server is the authority; these only give early feedback.

// Mirrors the server's defense-in-depth contact check (src/utils/contactDetails.js in the backend).
const contactDetailsPattern = /(?:\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b|\b(?:https?:\/\/|www\.)\S+|(?<![\w+])\+\d[\d\s().-]{6,}\d\b|\b\d{10,15}\b)/i;

export const reviewStatusLabels = {
  pending: 'Waiting for moderation',
  published: 'Published',
  rejected: 'Not published',
};

export function reviewStatusLabel(status) {
  return reviewStatusLabels[status] ?? status ?? '';
}

export function reviewStatusClass(status) {
  if (status === 'published') return 'open';
  if (status === 'rejected') return 'cancelled';
  return 'draft';
}

/** Returns an error message for review or reply text, or '' when it can be sent. */
export function reviewTextError(text, { min, max }) {
  const trimmed = String(text ?? '').trim();
  if (trimmed.length < min) return `Write at least ${min} characters.`;
  if (trimmed.length > max) return `Keep it under ${max} characters.`;
  if (contactDetailsPattern.test(trimmed)) return 'Remove emails, phone numbers and links.';
  return '';
}

/** Whole days left to edit, rounded up; 0 once the window has closed. */
export function editDaysLeft(editableUntil, now = new Date()) {
  if (!editableUntil) return 0;
  const remaining = new Date(editableUntil).getTime() - now.getTime();
  return remaining > 0 ? Math.ceil(remaining / 86400000) : 0;
}
