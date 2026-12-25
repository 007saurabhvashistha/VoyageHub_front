import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, MessageSquareQuote, RefreshCw, ShieldCheck } from 'lucide-react';
import { decideWrittenReview, getAdminWrittenReviews } from './api.js';
import { reviewStatusClass, reviewStatusLabel } from './writtenReviews.js';
import { SkeletonList } from './Skeleton.jsx';

const statuses = ['pending', 'published', 'rejected'];

function ModerationActions({ review, target, notes, setNotes, busyKey, onDecide }) {
  const key = `${review.id}:${target}`;
  const status = target === 'comment' ? review.commentStatus : review.replyStatus;
  const note = notes[key] ?? '';
  if (!['pending', 'published'].includes(status)) return null;
  return <>
    <label className="field-label">{status === 'pending' ? 'Rejection reason (required to reject)' : 'Take-down reason'}<textarea className="form-input" value={note} onChange={(event) => setNotes((current) => ({ ...current, [key]: event.target.value }))} maxLength="500" /></label>
    <div className="verification-actions">
      {status === 'pending' && <button className="primary-button" disabled={busyKey === key} onClick={() => onDecide(review, target, 'published', note)}><Check size={15} />Publish</button>}
      <button className="secondary-button reject-button" disabled={busyKey === key || note.trim().length < 5} onClick={() => onDecide(review, target, 'rejected', note)}>{status === 'pending' ? 'Reject' : 'Take down'}</button>
    </div>
  </>;
}

export function AdminWrittenReviews() {
  const [status, setStatus] = useState('pending');
  const [notes, setNotes] = useState({});
  const [busyKey, setBusyKey] = useState('');
  const [actionError, setActionError] = useState('');
  const queryClient = useQueryClient();
  const reviewsQuery = useQuery({ queryKey: ['admin', 'written-reviews', status], queryFn: () => getAdminWrittenReviews(status), staleTime: 0 });
  const reviews = reviewsQuery.data?.reviews ?? [];
  const loading = reviewsQuery.isFetching;
  const error = actionError || (!loading && reviewsQuery.error?.message) || '';

  async function decide(review, target, decision, note) {
    const key = `${review.id}:${target}`;
    setBusyKey(key);
    setActionError('');
    try {
      await decideWrittenReview(review.id, target, decision, note.trim());
      await queryClient.invalidateQueries({ queryKey: ['admin', 'written-reviews'] });
    } catch (requestError) {
      setActionError(requestError.message);
    } finally {
      setBusyKey('');
    }
  }

  return (
    <>
      <div className="page-heading admin-heading outbox-heading"><div><p className="eyebrow">TRUST AND SAFETY</p><h2>Written reviews</h2><p className="page-subtitle">Nothing is public until published here. Reviewers are shown to others by business type only.{reviewsQuery.data && !reviewsQuery.data.enabled ? ' The feature is switched off in platform settings, so nothing is shown to users yet.' : ''}</p></div><button className="secondary-button" onClick={() => { setActionError(''); reviewsQuery.refetch(); }} disabled={loading}><RefreshCw size={15} />Refresh</button></div>
      <section className="surface-section admin-queue admin-written-reviews">
        <label className="field-label">Status<select className="form-select" value={status} onChange={(event) => { setActionError(''); setStatus(event.target.value); }}>{statuses.map((item) => <option key={item} value={item}>{reviewStatusLabel(item)}</option>)}</select></label>
        {error && <div className="auth-error" role="alert">{error}</div>}
        {loading ? <SkeletonList rows={3} lines={3} label="Loading reviews..." /> : reviews.length ? reviews.map((review) => (
          <article className="dispute-admin-entry" key={review.id}>
            <div className="verification-title"><span className="role-option-icon"><MessageSquareQuote size={17} /></span><div><h3>{review.requestCode} / {review.rating} / 5</h3><span>{review.reviewerName} about {review.revieweeName}</span></div><span className={`status-pill ${reviewStatusClass(review.commentStatus)}`}><i />{reviewStatusLabel(review.commentStatus)}</span></div>
            <p>{review.comment}</p>
            {review.commentModerationNote && <p className="privacy-note"><ShieldCheck size={15} />Note: {review.commentModerationNote}</p>}
            <ModerationActions review={review} target="comment" notes={notes} setNotes={setNotes} busyKey={busyKey} onDecide={decide} />
            {review.reply && <>
              <div className="verification-title"><div><h3>Reply from {review.revieweeName}</h3></div><span className={`status-pill ${reviewStatusClass(review.replyStatus)}`}><i />{reviewStatusLabel(review.replyStatus)}</span></div>
              <p>{review.reply}</p>
              {review.replyModerationNote && <p className="privacy-note"><ShieldCheck size={15} />Note: {review.replyModerationNote}</p>}
              {review.commentStatus === 'published' && <ModerationActions review={review} target="reply" notes={notes} setNotes={setNotes} busyKey={busyKey} onDecide={decide} />}
            </>}
          </article>
        )) : <div className="empty-state"><ShieldCheck size={22} /><strong>No reviews in this queue</strong><span>Written reviews and replies will appear here for moderation.</span></div>}
      </section>
    </>
  );
}
