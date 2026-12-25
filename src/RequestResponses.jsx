import { useEffect, useState } from 'react';
import { Check, Clock3, Eye, EyeOff, Minus, X } from 'lucide-react';
import { getRequestSellerResponses } from './api.js';
import { labelFor } from './referenceData.js';
import { SkeletonList } from './Skeleton.jsx';

const responseLabels = {
  offered: 'Offer sent',
  viewed: 'Viewed',
  not_viewed: 'Not viewed yet',
  declined: 'Declined',
  removed: 'No longer matched',
};

export function deadlineCountdown(deadline, now = Date.now()) {
  if (!deadline) return null;
  const remainingMs = new Date(deadline).getTime() - now;
  if (Number.isNaN(remainingMs)) return null;
  if (remainingMs <= 0) return { expired: true, text: 'Deadline passed' };
  const minutes = Math.floor(remainingMs / 60000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  const text = days > 0 ? `${days}d ${hours}h left` : hours > 0 ? `${hours}h ${mins}m left` : `${mins}m left`;
  return { expired: false, urgent: remainingMs < 6 * 60 * 60 * 1000, text };
}

export function DeadlineCountdown({ deadline }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const countdown = deadlineCountdown(deadline, now);
  if (!countdown) return null;
  return (
    <span className={`status-pill ${countdown.expired ? 'expired' : countdown.urgent ? 'draft' : 'open'}`} title={`Response deadline ${new Date(deadline).toLocaleString()}`}>
      <Clock3 size={12} />{countdown.text}
    </span>
  );
}

export function SellerResponsePanel({ request }) {
  const [state, setState] = useState({ loading: true, error: '', data: null });
  const published = request && request.status !== 'draft';

  useEffect(() => {
    if (!published) return undefined;
    let active = true;
    setState({ loading: true, error: '', data: null });
    getRequestSellerResponses(request.id)
      .then((data) => { if (active) setState({ loading: false, error: '', data }); })
      .catch((error) => { if (active) setState({ loading: false, error: error.message || 'Seller responses could not be loaded.', data: null }); });
    return () => { active = false; };
  }, [request?.id, published]);

  if (!published) return null;
  const sellers = (state.data?.sellers ?? []).filter((seller) => seller.responseStatus !== 'removed');
  const summary = state.data?.summary;

  return (
    <details className="seller-response-panel">
      <summary>
        <strong>Seller responses</strong>
        {request.status === 'open' && <DeadlineCountdown deadline={request.responseDeadline} />}
        {summary && <span className="table-secondary">{summary.matched} matched / {summary.offered} offered / {summary.viewed} viewed / {summary.declined} declined / {summary.notViewed} not viewed</span>}
      </summary>
      {state.loading ? <SkeletonList rows={2} avatar={false} label="Loading seller responses..." />
        : state.error ? <p className="auth-error" role="alert">{state.error}</p>
          : sellers.length ? (
            <ul className="seller-response-list">
              {sellers.map((seller) => (
                <li key={seller.organizationId}>
                  <span><strong>{seller.name}</strong><small>{seller.type === 'hotelier' ? 'Hotel' : 'DMC'}{seller.matchType === 'invited' ? ' / invited' : ''}</small></span>
                  <span className={`response-status response-${seller.responseStatus}`}>
                    {seller.responseStatus === 'offered' ? <Check size={13} /> : seller.responseStatus === 'declined' ? <X size={13} /> : seller.responseStatus === 'viewed' ? <Eye size={13} /> : <EyeOff size={13} />}
                    {responseLabels[seller.responseStatus] ?? seller.responseStatus}
                  </span>
                </li>
              ))}
            </ul>
          ) : <p className="table-secondary">No verified sellers have been matched yet.</p>}
      <p className="privacy-note">Decline reasons stay private to each seller.</p>
    </details>
  );
}

function boolCell(value) {
  if (value === true) return <span className="matrix-yes" aria-label="Yes"><Check size={14} /></span>;
  if (value === false) return <span className="matrix-no" aria-label="No"><X size={14} /></span>;
  return <span className="matrix-unknown" aria-label="Not stated"><Minus size={14} /></span>;
}

// Rows are the union of every offer's inclusions and exclusions; an item neither listed is shown as not stated.
export function buildInclusionMatrix(offers) {
  const items = [];
  const seen = new Set();
  for (const offer of offers) {
    for (const item of [...(offer.inclusions ?? []), ...(offer.exclusions ?? [])]) {
      if (!seen.has(item)) { seen.add(item); items.push(item); }
    }
  }
  return items.map((item) => ({
    item,
    cells: offers.map((offer) => (offer.inclusions ?? []).includes(item) ? true : (offer.exclusions ?? []).includes(item) ? false : null),
  }));
}

export function OfferInclusionMatrix({ offers, reference }) {
  if (offers.length < 2) return null;
  const rows = buildInclusionMatrix(offers);
  const dateText = (value) => value ? new Date(value).toLocaleDateString() : '-';
  return (
    <details className="inclusion-matrix">
      <summary><strong>Compare inclusions and terms side by side</strong></summary>
      <div className="table-scroll">
        <table className="request-table matrix-table">
          <thead>
            <tr><th scope="col">ITEM</th>{offers.map((offer) => <th scope="col" key={offer.id}>{offer.sellerName}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.item}><th scope="row">{labelFor(reference?.offerInclusions, row.item) || row.item}</th>{row.cells.map((cell, index) => <td key={offers[index].id}>{boolCell(cell)}</td>)}</tr>
            ))}
            <tr><th scope="row">Free cancellation until</th>{offers.map((offer) => <td key={offer.id}>{dateText(offer.freeCancellationUntil)}</td>)}</tr>
            <tr><th scope="row">Cancellation policy</th>{offers.map((offer) => <td key={offer.id}><small>{offer.cancellationPolicy || '-'}</small></td>)}</tr>
            <tr><th scope="row">Valid until</th>{offers.map((offer) => <td key={offer.id}>{dateText(offer.validityUntil)}</td>)}</tr>
            {offers.some((offer) => offer.kind === 'hotel_room') && <tr><th scope="row">Taxes included</th>{offers.map((offer) => <td key={offer.id}>{boolCell(offer.taxesIncluded)}</td>)}</tr>}
          </tbody>
        </table>
      </div>
    </details>
  );
}
