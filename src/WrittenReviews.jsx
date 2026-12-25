import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Flag, MessageSquareQuote, Star, X } from 'lucide-react';
import { getBookingWrittenReview, getOrganizationWrittenReviews, getRequestAgencyWrittenReviews, replyToBookingWrittenReview, saveBookingWrittenReview } from './api.js';
import { useCan } from './capabilities.js';
import { ReportDialog } from './ReportDialog.jsx';
import { editDaysLeft, reviewStatusClass, reviewStatusLabel, reviewTextError } from './writtenReviews.js';

function StatusPill({ status }) {
  return <span className={`status-pill ${reviewStatusClass(status)}`}><i />{reviewStatusLabel(status)}</span>;
}

/** Written review for one booking: the author's own review, and the review received with a single reply. */
export function BookingWrittenReview({ booking }) {
  const canManage = useCan('booking.manage');
  const queryClient = useQueryClient();
  const queryKey = ['written-review', booking.id];
  const reviewQuery = useQuery({ queryKey, queryFn: () => getBookingWrittenReview(booking.id), staleTime: 0 });
  const [comment, setComment] = useState(null);
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reporting, setReporting] = useState(false);
  const data = reviewQuery.data;
  if (!data?.enabled) return null;

  const { own, received, limits } = data;
  const draft = comment ?? own?.comment ?? '';
  const commentError = reviewTextError(draft, { min: limits.commentMin, max: limits.commentMax });
  const replyError = reviewTextError(reply, { min: limits.replyMin, max: limits.replyMax });

  async function run(action) {
    setBusy(true);
    setError('');
    try {
      await action();
      await queryClient.invalidateQueries({ queryKey });
      setComment(null);
      setReply('');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="written-review">
      <p className="privacy-note"><MessageSquareQuote size={15} />Written reviews are checked by the platform before anyone sees them. Your organization is shown only as its business type, never by name.</p>
      {own && <div className="booking-change-heading"><strong>Your written review</strong><StatusPill status={own.status} /></div>}
      {own && <p>{own.comment}</p>}
      {own?.moderationNote && <p className="privacy-note">Moderator note: {own.moderationNote}</p>}
      {own?.reply && <p className="privacy-note">Their reply: {own.reply.text}</p>}
      {!data.hasRating && <p className="privacy-note">Submit your star rating to add a written review.</p>}
      {data.canWrite && canManage && <form className="booking-change-form" onSubmit={(event) => { event.preventDefault(); run(() => saveBookingWrittenReview(booking.id, draft.trim())); }}>
        <label className="field-label">{own ? `Edit your review (${editDaysLeft(own.editableUntil)} day(s) left; edits are checked again)` : `Write a review (editable for ${data.editWindowDays} days)`}
          <textarea className="form-input" value={draft} onChange={(event) => setComment(event.target.value)} minLength={limits.commentMin} maxLength={limits.commentMax} placeholder="Describe the service you received. Do not include contact details or links." required />
        </label>
        {draft.trim() && commentError && <p className="written-review-hint">{commentError}</p>}
        <div className="modal-actions"><button className="secondary-button" disabled={busy || Boolean(commentError) || draft.trim() === own?.comment}>{own ? 'Save changes' : 'Submit review'}</button></div>
      </form>}
      {received && <>
        <div className="booking-change-heading"><strong>Review of your organization ({received.rating} / 5)</strong><button type="button" className="icon-button" aria-label="Report this review" title="Report this review" onClick={() => setReporting(true)}><Flag size={14} /></button></div>
        <p>{received.comment}</p>
        {received.reply && <div className="booking-change-heading"><span>Your reply: {received.reply.text}</span><StatusPill status={received.reply.status} /></div>}
        {received.reply?.moderationNote && <p className="privacy-note">Moderator note: {received.reply.moderationNote}</p>}
        {received.canReply && canManage && <form className="booking-change-form" onSubmit={(event) => { event.preventDefault(); run(() => replyToBookingWrittenReview(booking.id, reply.trim())); }}>
          <label className="field-label">Reply once (checked before it is shown)<textarea className="form-input" value={reply} onChange={(event) => setReply(event.target.value)} minLength={limits.replyMin} maxLength={limits.replyMax} required /></label>
          {reply.trim() && replyError && <p className="written-review-hint">{replyError}</p>}
          <div className="modal-actions"><button className="secondary-button" disabled={busy || Boolean(replyError)}>Send reply</button></div>
        </form>}
      </>}
      {error && <p className="auth-error" role="alert">{error}</p>}
      {reporting && <ReportDialog target={{ type: 'review', id: received.id, label: 'written review' }} onClose={() => setReporting(false)} />}
    </div>
  );
}

/**
 * Published reviews of an organization; renders nothing while the feature is off or there are none.
 * Sellers pass requestId (they never receive the agency's organization id); agencies pass organizationId.
 */
export function OrganizationReviewsLink({ organizationId, requestId, organizationName }) {
  const [open, setOpen] = useState(false);
  const reviewsQuery = useQuery({
    queryKey: requestId ? ['request-agency-written-reviews', requestId] : ['organization-written-reviews', organizationId],
    queryFn: () => (requestId ? getRequestAgencyWrittenReviews(requestId) : getOrganizationWrittenReviews(organizationId)),
    enabled: Boolean(requestId || organizationId),
    staleTime: 300000,
  });
  const reviews = reviewsQuery.data?.enabled ? reviewsQuery.data.reviews : [];
  if (!reviews.length) return null;

  return (
    <>
      <button type="button" className="text-button written-reviews-link" onClick={() => setOpen(true)}>{reviews.length} written review{reviews.length === 1 ? '' : 's'}</button>
      {open && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setOpen(false)}>
        <section className="modal" role="dialog" aria-modal="true" aria-labelledby="written-reviews-title">
          <div className="modal-heading"><div><p className="eyebrow">VERIFIED BOOKINGS</p><h2 id="written-reviews-title">Reviews of {organizationName}</h2></div><button className="icon-button" aria-label="Close reviews" onClick={() => setOpen(false)}><X size={18} /></button></div>
          <p className="modal-copy">Written by businesses after a completed booking and checked by the platform before publishing.</p>
          <ol className="booking-change-list">{reviews.map((review) => <li key={review.id}>
            <strong><Star size={12} aria-hidden="true" /> {review.rating} / 5 · {review.reviewerLabel}</strong>
            <p>{review.comment}</p>
            {review.reply && <p className="privacy-note">Reply from {organizationName}: {review.reply.text}</p>}
            <time>{new Date(review.publishedAt).toLocaleDateString()}</time>
          </li>)}</ol>
        </section>
      </div>}
    </>
  );
}
