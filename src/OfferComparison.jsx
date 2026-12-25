import { useEffect, useState } from 'react';
import { ArrowDownUp, CalendarDays, Clock3, Flag, MessageSquareText, Paperclip, Star, UsersRound, X } from 'lucide-react';
import { addDays, addHours, differenceInCalendarDays, format, parseISO } from 'date-fns';
import { AttachmentList, OfferDetails } from './OfferForm.jsx';
import { useCan } from './capabilities.js';
import { formatMinor, toMinorUnits } from './money.js';
import { OfferPrice, Price } from './useDisplayCurrency.jsx';
import { labelFor, useReferenceData } from './referenceData.js';
import { DestinationPicker } from './DestinationPicker.jsx';
import { LeadBadges, StopsEditor } from './LeadDestinations.jsx';
import { OfferInclusionMatrix, SellerResponsePanel } from './RequestResponses.jsx';
import { getRequestMessages, sendRequestMessage, sendMessageAttachment } from './api.js';
import { OrganizationReviewsLink } from './WrittenReviews.jsx';
import { SkeletonList, SkeletonRegion, SkeletonText } from './Skeleton.jsx';

export function OfferComparison({ request, offers, onAward, onUndoAward, onShortlist, onNegotiate, onWithdrawNegotiation, onChangeTrip, onRepost, onMessage, onReport, onClose }) {
  const { data: reference } = useReferenceData();
  const [awardSelections, setAwardSelections] = useState([]);
  const [negotiationTarget, setNegotiationTarget] = useState(null);
  const [notSelectedReason, setNotSelectedReason] = useState('');
  const [awarding, setAwarding] = useState(false);
  const [sortBy, setSortBy] = useState('price_asc');
  const canAwardRole = useCan('request.award');
  const canAward = ['open', 'closed'].includes(request.status) && canAwardRole;
  const canChangeTrip = useCan('request.write') && request.status === 'open';
  const canMessage = useCan('message.write');
  const canWriteRequest = useCan('request.write');
  const canNegotiate = useCan('request.write') && ['open', 'closed'].includes(request.status);
  const awaitingCount = offers.filter((offer) => offer.needsReconfirmation).length;
  const awardTarget = awardSelections.length > 0;
  const canUndo = canAwardRole && request.status === 'awarded' && request.awardUndoUntil && new Date(request.awardUndoUntil) > new Date();

  async function confirmAward() {
    setAwarding(true);
    await onAward(awardSelections.map(({ offer, option }) => ({ offerId: offer.id, optionId: option?.id ?? null })), notSelectedReason);
    setAwarding(false);
  }

  async function undoAward() {
    setAwarding(true);
    await onUndoAward(notSelectedReason);
    setAwarding(false);
  }

  const awardable = (offer) => canAward && ['submitted', 'shortlisted'].includes(offer.status);
  const startAward = (offer, option) => setAwardSelections([{ offer, option }]);
  const selectedOfferIds = new Set(awardSelections.map(({ offer }) => offer.id));
  const splitCandidates = offers.filter((offer) => awardable(offer) && !offer.needsReconfirmation && !selectedOfferIds.has(offer.id));
  const canSplit = reference && awardSelections.length < reference.limits.maxAwardsPerRequest && splitCandidates.length > 0;

  function addSplitSelection(value) {
    const [offerId, optionId] = value.split(':');
    const offer = offers.find((item) => item.id === offerId);
    if (offer) setAwardSelections((current) => [...current, { offer, option: offer.options?.find((item) => item.id === optionId) ?? null }]);
  }

  const sortedOffers = [...offers].sort((left, right) => {
    if (sortBy === 'price_asc') {
      const leftPrice = left.comparisonTotalMinor ?? left.estimatedTotalMinor ?? left.totalPriceMinor ?? 0;
      const rightPrice = right.comparisonTotalMinor ?? right.estimatedTotalMinor ?? right.totalPriceMinor ?? 0;
      return leftPrice - rightPrice;
    }
    if (sortBy === 'price_desc') {
      const leftPrice = left.comparisonTotalMinor ?? left.estimatedTotalMinor ?? left.totalPriceMinor ?? 0;
      const rightPrice = right.comparisonTotalMinor ?? right.estimatedTotalMinor ?? right.totalPriceMinor ?? 0;
      return rightPrice - leftPrice;
    }
    if (sortBy === 'rating_desc') {
      const rLeft = left.sellerRatingAverage ?? -1;
      const rRight = right.sellerRatingAverage ?? -1;
      if (rRight !== rLeft) return rRight - rLeft;
      return (right.sellerRatingCount ?? 0) - (left.sellerRatingCount ?? 0);
    }
    if (sortBy === 'response_time_asc') {
      const tLeft = left.sellerResponseTimeMinutes ?? left.responseTimeMinutes ?? 999999;
      const tRight = right.sellerResponseTimeMinutes ?? right.responseTimeMinutes ?? 999999;
      return tLeft - tRight;
    }
    if (sortBy === 'inclusions_desc') {
      return (right.inclusions?.length ?? 0) - (left.inclusions?.length ?? 0);
    }
    return 0;
  });

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="modal comparison-modal" role="dialog" aria-modal="true" aria-labelledby="comparison-title">
        <div className="modal-heading"><div><p className="eyebrow">AGENCY COMPARISON</p><h2 id="comparison-title">{request.destination} offers</h2></div><button className="icon-button" aria-label="Close comparison" onClick={onClose}><X size={18} /></button></div>
        <div className="trip-summary"><span><CalendarDays size={14} />{request.dates} / {request.nights} nights</span><span><UsersRound size={14} />{request.travelers}{request.roomCount ? ` / ${request.roomCount} rooms` : ''}</span>{request.tripChangedAt && <span className="status-pill draft"><i />Changed {new Date(request.tripChangedAt).toLocaleDateString()}</span>}{canChangeTrip && !awardTarget && <button className="secondary-button" onClick={onChangeTrip}>Change trip details</button>}{canWriteRequest && ['draft', 'open'].includes(request.status) && onRepost && !awardTarget && <button className="text-button" onClick={onRepost} title="The lead type cannot change after publishing. This cancels the lead and copies it into a new draft of the other type.">Repost as {labelFor(reference?.requirementTypes, reference?.requirementTypes.find((type) => type.value !== request.requirementType)?.value)}</button>}</div>
        <LeadBadges request={request} />
        {!awardTarget && !negotiationTarget && <SellerResponsePanel request={request} />}
        {awaitingCount > 0 && !awardTarget && <p className="trip-change-note">{awaitingCount} offer(s) were priced for earlier trip details. They can be awarded once the seller re-confirms or revises them.</p>}
        {canUndo && <div className="negotiation-notice">
          <p>Awarded {new Date(request.awardedAt).toLocaleTimeString()}. You can undo this decision until {new Date(request.awardUndoUntil).toLocaleTimeString()}, as long as no booking has been confirmed. Every offer becomes active again and sellers are told.</p>
          <input className="form-input" aria-label="Reason for undoing the award" value={notSelectedReason} onChange={(event) => setNotSelectedReason(event.target.value)} maxLength="300" placeholder="Optional reason shared with the sellers" />
          <div className="modal-actions"><button type="button" className="secondary-button" onClick={undoAward} disabled={awarding}>{awarding ? 'Undoing...' : 'Undo award'}</button></div>
        </div>}
        {awardTarget ? (
          <div className="award-confirm">
            <p className="modal-copy">Award {awardSelections.length > 1 ? 'parts of this trip to:' : 'this offer:'}</p>
            <ul className="attachment-list">{awardSelections.map(({ offer, option }, index) => <li key={offer.id}>
              <span><strong>{offer.sellerName}</strong>{(option?.label ?? offer.optionLabel) ? ` (${option?.label ?? offer.optionLabel})` : ''}</span>
              <span>{formatOfferPrice(option ? { ...offer, ...option } : offer)}</span>
              {index > 0 && <button type="button" className="icon-button" aria-label={`Remove ${offer.sellerName}`} onClick={() => setAwardSelections((current) => current.filter((_, itemIndex) => itemIndex !== index))}><X size={14} /></button>}
            </li>)}</ul>
            {canSplit && <label className="field-label">Split the trip: also award part of it to<select className="form-select" value="" onChange={(event) => addSplitSelection(event.target.value)}><option value="">Choose another seller's offer</option>{splitCandidates.flatMap((offer) => [
              <option key={offer.id} value={`${offer.id}:`}>{offer.sellerName}{offer.optionLabel ? ` - ${offer.optionLabel}` : ''} / {formatOfferPrice(offer)}</option>,
              ...(offer.options ?? []).map((option) => <option key={option.id} value={`${offer.id}:${option.id}`}>{offer.sellerName} - {option.label} / {formatOfferPrice({ ...offer, ...option })}</option>),
            ])}</select></label>}
            <p className="modal-copy">Every other active offer will be marked not selected. You can undo this for {reference?.limits.awardUndoWindowMinutes} minutes, until a booking is confirmed.</p>
            <label className="field-label" htmlFor="not-selected-reason">Optional reason shared with sellers who were not selected</label>
            <textarea id="not-selected-reason" className="form-input" value={notSelectedReason} onChange={(event) => setNotSelectedReason(event.target.value)} maxLength="300" placeholder="For example: client chose a higher hotel category" />
            <small className="table-secondary">Do not include contact details or links. {300 - notSelectedReason.length} characters left.</small>
            <div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setAwardSelections([])} disabled={awarding}>Back</button><button type="button" className="primary-button" onClick={confirmAward} disabled={awarding}>{awarding ? 'Awarding...' : awardSelections.length > 1 ? `Confirm award to ${awardSelections.length} sellers` : 'Confirm award'}</button></div>
          </div>
        ) : negotiationTarget ? (
          <NegotiationForm offer={negotiationTarget} onCancel={() => setNegotiationTarget(null)} onSubmit={async (payload) => {
            const failure = await onNegotiate(negotiationTarget, payload);
            if (!failure) setNegotiationTarget(null);
            return failure;
          }} />
        ) : offers.length ? (
          <>
            <div className="comparison-toolbar" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '8px 0 12px 0' }}>
              <span style={{ fontSize: '12px', color: 'var(--text-3)', fontWeight: 500 }}>
                {sortedOffers.length} {sortedOffers.length === 1 ? 'offer' : 'offers'} received
              </span>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--text-3)' }}>
                <ArrowDownUp size={14} />
                Sort:
                <select
                  className="form-select"
                  style={{ padding: '3px 8px', fontSize: '11px', width: 'auto' }}
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                >
                  <option value="price_asc">Lowest price</option>
                  <option value="price_desc">Highest price</option>
                  <option value="rating_desc">Highest seller rating</option>
                  <option value="response_time_asc">Fastest response time</option>
                  <option value="inclusions_desc">Most inclusions</option>
                </select>
              </label>
            </div>
            <OfferInclusionMatrix offers={sortedOffers} reference={reference} />
            <div className="comparison-list">
              {sortedOffers.map((offer) => (
                <article className="comparison-offer" key={offer.id}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <strong>{offer.sellerName}</strong>
                      {offer.sellerRatingAverage != null ? (
                        <span className="seller-rating-pill" style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '11px', color: 'var(--tone-amber-fg)', fontWeight: 600, background: 'var(--tone-amber-bg)', padding: '1px 6px', borderRadius: '12px' }}>
                          <Star size={11} fill="#F59E0B" color="#F59E0B" />
                          {Number(offer.sellerRatingAverage).toFixed(1)} ({offer.sellerRatingCount ?? 0})
                        </span>
                      ) : (
                        <span style={{ fontSize: '10px', color: 'var(--text-4)' }}>No ratings yet</span>
                      )}
                      <OrganizationReviewsLink organizationId={offer.sellerOrganizationId} organizationName={offer.sellerName} />
                      {(offer.sellerResponseTimeMinutes != null || offer.responseTimeMinutes != null) && (
                        <span className="seller-response-pill" style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '10px', color: 'var(--text-3)', background: 'var(--surface-3)', padding: '1px 6px', borderRadius: '12px' }}>
                          <Clock3 size={11} />
                          ~{offer.sellerResponseTimeMinutes ?? offer.responseTimeMinutes}m reply
                        </span>
                      )}
                      {offer.matchType && offer.matchType !== 'full' && (
                        <span className={`lead-badge match-${offer.matchType}`}>
                          {labelFor(reference?.matchTypes, offer.matchType)}
                        </span>
                      )}
                      {(offer.comparisonLabels || []).map((labelKey) => (
                        <span key={labelKey} className={`lead-badge badge-${labelKey}`}>
                          {labelFor(reference?.comparisonLabels, labelKey) || labelKey}
                        </span>
                      ))}
                    </div>
                    <small>{offer.kind === 'hotel_room' ? `${offer.hotelPropertyName ? `${offer.hotelPropertyName} / ` : ''}${offer.roomType} / ${offer.roomCount ?? 1} room(s)` : 'Land package'} · valid through {new Date(offer.validityUntil).toLocaleDateString()}</small>
                    <span>{offer.inclusions.map((item) => labelFor(reference?.offerInclusions, item)).join(', ')}</span>
                    <OfferDetails offer={offer} />
                    <OfferOptionList offer={offer} reference={reference} canAward={awardable(offer)} onAward={(option) => startAward(offer, option)} />
                    {offer.openNegotiation && <span className="status-pill draft"><i />{labelFor(reference?.negotiationKinds, offer.openNegotiation.kind)} sent{offer.openNegotiation.counterPriceMinor != null ? `: ${formatMinor(offer.openNegotiation.counterPriceMinor, offer.currency)}` : ''}{offer.openNegotiation.optionLabel ? ` (${offer.openNegotiation.optionLabel})` : ''}, waiting for the seller</span>}
                  </div>
                  <div className="comparison-price-block">
                    {offer.optionLabel && <small>{offer.optionLabel}</small>}
                    <strong className="comparison-price"><OfferPrice offer={offer} /></strong>
                    {offer.kind === 'hotel_room' && offer.estimatedTotalMinor != null && <small>Est. stay <Price amountMinor={offer.estimatedTotalMinor} currency={offer.currency} /></small>}
                    {offer.perTravellerMinor != null && <small><Price amountMinor={offer.perTravellerMinor} currency={offer.currency} /> per traveller ({offer.travellers})</small>}
                  </div>
                  <div className="comparison-actions">
                    {offer.needsReconfirmation && <span className="status-pill draft" title="The seller has not yet confirmed this price for the updated trip."><i />Awaiting re-confirmation</span>}
                    {canWriteRequest && ['open', 'closed'].includes(request.status) && ['submitted', 'shortlisted'].includes(offer.status) && <button className="secondary-button" onClick={() => onShortlist(offer, offer.status !== 'shortlisted')}>{offer.status === 'shortlisted' ? 'Remove shortlist' : 'Shortlist'}</button>}
                    {canMessage && <button className="secondary-button" onClick={() => onMessage(offer)}><MessageSquareText size={14} />Message</button>}
                    {canNegotiate && ['submitted', 'shortlisted'].includes(offer.status) && (offer.openNegotiation
                      ? <button className="secondary-button" onClick={() => onWithdrawNegotiation(offer)}>Withdraw request</button>
                      : <button className="secondary-button" onClick={() => setNegotiationTarget(offer)}>Negotiate</button>)}
                    {awardable(offer) && <button className="primary-button" disabled={offer.needsReconfirmation} onClick={() => startAward(offer, null)}>{offer.options?.length ? 'Award main option' : 'Award offer'}</button>}
                    <button className="text-button report-link" onClick={() => onReport(offer)}><Flag size={13} />Report</button>
                  </div>
                </article>
              ))}
            </div>
          </>
        ) : <div className="empty-state"><MessageSquareText size={22} /><strong>No verified offers yet</strong><span>Offers from verified sellers will appear here.</span></div>}
        <p className="privacy-note">Awarding does not confirm a booking or release guest details.</p>
      </section>
    </div>
  );
}

export function DeadlineExtensionModal({ request, onClose, onSave }) {
  const { data: reference } = useReferenceData();
  const [responseDeadline, setResponseDeadline] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const now = new Date();
  const deadlineLimits = reference?.limits.requestDeadline;
  const inputFormat = "yyyy-MM-dd'T'HH:mm";
  const currentDeadline = new Date(request.responseDeadline);
  const minDeadline = deadlineLimits ? new Date(Math.max(currentDeadline.getTime(), addHours(now, deadlineLimits.minHours).getTime())) : currentDeadline;
  const maxDeadline = deadlineLimits ? addDays(now, deadlineLimits.maxDays) : addDays(now, 30);

  useEffect(() => {
    if (!deadlineLimits || responseDeadline) return;
    const suggested = new Date(Math.min(Math.max(currentDeadline.getTime() + deadlineLimits.minHours * 60 * 60 * 1000, minDeadline.getTime()), maxDeadline.getTime()));
    setResponseDeadline(format(suggested, inputFormat));
  // eslint-disable-next-line react-hooks/exhaustive-deps -- intentionally runs only when the listed inputs change
  }, [deadlineLimits, request.id]);

  async function submit(event) {
    event.preventDefault();
    setError('');
    const nextDeadline = new Date(responseDeadline);
    if (Number.isNaN(nextDeadline.getTime()) || nextDeadline <= currentDeadline) {
      setError('Choose a deadline later than the current deadline.');
      return;
    }
    setSaving(true);
    const failure = await onSave({ response_deadline: nextDeadline.toISOString(), note: note.trim() || null });
    setSaving(false);
    if (failure) setError(failure);
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="modal request-modal" role="dialog" aria-modal="true" aria-labelledby="deadline-modal-title">
        <div className="modal-heading"><div><p className="eyebrow">AGENCY WORKSPACE / {request.requestCode}</p><h2 id="deadline-modal-title">Extend response deadline</h2></div><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={18} /></button></div>
        {!deadlineLimits ? <SkeletonRegion label="Loading deadline limits..."><SkeletonText lines={4} /></SkeletonRegion> : <form className="request-form" onSubmit={submit}>
          <label className="field-label">New response deadline<input className="form-input" type="datetime-local" value={responseDeadline} min={format(minDeadline, inputFormat)} max={format(maxDeadline, inputFormat)} onChange={(event) => setResponseDeadline(event.target.value)} required /></label>
          <label className="field-label">Note for matched sellers<textarea className="form-input" value={note} onChange={(event) => setNote(event.target.value)} maxLength="500" placeholder="Optional update" /></label>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button type="submit" className="primary-button" disabled={saving}>{saving ? 'Saving...' : 'Extend deadline'}</button></div>
        </form>}
      </section>
    </div>
  );
}

export function TripChangeModal({ request, onClose, onSave }) {
  const { data: reference } = useReferenceData();
  const [dateMode, setDateMode] = useState(request.travelMonth ? 'month' : 'exact');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const now = new Date();
  const deadlineLimits = reference?.limits.requestDeadline;
  const deadlineInputFormat = "yyyy-MM-dd'T'HH:mm";
  const currentDeadline = new Date(request.responseDeadline);
  const earliestDeadline = deadlineLimits ? new Date(Math.max(currentDeadline.getTime(), addHours(now, deadlineLimits.minHours).getTime())) : currentDeadline;
  const needsExtension = deadlineLimits && currentDeadline < addHours(now, deadlineLimits.minHours);
  const isHotelOnly = reference?.requirementTypes.find((type) => type.value === request.requirementType)?.audience === 'hotelier';
  const initialStops = (request.destinations ?? []).map((stop) => ({ destination: { id: stop.destinationId, name: stop.name, kind: stop.kind, label: stop.name }, nights: stop.nights ?? '' }));
  const [stops, setStops] = useState(initialStops);
  const stopsKey = (list) => list.map((stop) => `${stop.destination.id}:${stop.nights || ''}`).join('|');
  const destinationsChanged = stopsKey(stops) !== stopsKey(initialStops);

  async function submit(event) {
    event.preventDefault();
    setError('');
    const form = new FormData(event.currentTarget);
    const startDate = form.get('travelStartDate');
    const endDate = form.get('travelEndDate');
    const nights = dateMode === 'exact' ? differenceInCalendarDays(parseISO(endDate), parseISO(startDate)) : Number(form.get('nights'));
    const childrenCount = Number(form.get('children') ?? 0);
    const childAges = String(form.get('childAges') ?? '').split(/[\s,;]+/).filter(Boolean).map(Number);
    const childRange = reference?.travellerTypes.find((traveller) => traveller.value === 'child');
    if (childrenCount > 0 && (childAges.length !== childrenCount || childAges.some((age) => !Number.isInteger(age) || age < childRange.minAge || age > childRange.maxAge))) {
      setError(`Enter one age between ${childRange.minAge} and ${childRange.maxAge} for each child.`);
      return;
    }
    if (nights < 1) {
      setError('Travel end must be after travel start.');
      return;
    }
    if (!stops.length) {
      setError('Keep at least one destination.');
      return;
    }
    const deadline = form.get('responseDeadline');
    setSaving(true);
    const failure = await onSave({
      ...(destinationsChanged ? { destinations: stops.map((stop) => ({ destination_id: stop.destination.id, nights: stop.nights ? Number(stop.nights) : null })) } : {}),
      travel_start_date: dateMode === 'exact' ? startDate : null,
      travel_end_date: dateMode === 'exact' ? endDate : null,
      travel_month: dateMode === 'month' ? form.get('travelMonth') : null,
      nights,
      adults: Number(form.get('adults')),
      children: Number(form.get('children')),
      infants: Number(form.get('infants')),
      child_ages: childAges,
      special_requests: String(form.get('specialRequests') ?? '').trim() || null,
      room_count: form.get('roomCount') ? Number(form.get('roomCount')) : null,
      response_deadline: deadline ? new Date(deadline).toISOString() : null,
      note: form.get('note') || null,
    });
    setSaving(false);
    if (failure) setError(failure);
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="modal request-modal" role="dialog" aria-modal="true" aria-labelledby="trip-change-title">
        <div className="modal-heading"><div><p className="eyebrow">REQUEST {request.requestCode}</p><h2 id="trip-change-title">Change trip details</h2></div><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={18} /></button></div>
        <p className="modal-copy">Matched sellers are notified. Offers already received must be re-confirmed or revised by the seller before you can award them.</p>
        {!reference ? <SkeletonRegion label="Loading request options..."><SkeletonText lines={5} /></SkeletonRegion> : (
          <form className="request-form" onSubmit={submit}>
            {isHotelOnly
              ? <DestinationPicker label="Destination" value={stops.map((stop) => stop.destination)} onChange={(chosen) => setStops(chosen.map((destination) => ({ destination, nights: '' })))} kinds={reference.limits.hotelLeadAllowedDestinationKinds ?? []} />
              : <StopsEditor stops={stops} onChange={setStops} max={reference.limits.maxRequestDestinations ?? 1} />}
            {destinationsChanged && <p className="table-secondary">Changing the destination re-routes the lead: sellers outside the new area lose access unless they already sent an offer, and sellers in the new area are alerted. The lead type stays {labelFor(reference.requirementTypes, request.requirementType)}.</p>}
            <div className="request-form-grid"><label className="field-label">Date mode<select className="form-select" aria-label="Date mode" value={dateMode} onChange={(event) => setDateMode(event.target.value)}><option value="exact">Exact dates</option><option value="month">Month and nights</option></select></label>{dateMode === 'exact' ? <><label className="field-label">Arrival<input className="form-input" name="travelStartDate" type="date" min={format(now, 'yyyy-MM-dd')} defaultValue={request.travelStartDate ?? ''} required /></label><label className="field-label">Departure<input className="form-input" name="travelEndDate" type="date" min={format(now, 'yyyy-MM-dd')} defaultValue={request.travelEndDate ?? ''} required /></label></> : <><label className="field-label">Travel month<input className="form-input" name="travelMonth" type="month" min={format(now, 'yyyy-MM')} defaultValue={request.travelMonth ?? ''} required /></label><label className="field-label">Nights<input className="form-input" name="nights" type="number" min="1" max="90" defaultValue={request.nights} required /></label></>}
              <label className="field-label">Adults<input className="form-input" name="adults" type="number" min="1" max="100" defaultValue={request.adults} required /></label><label className="field-label">Children<input className="form-input" name="children" type="number" min="0" max="80" defaultValue={request.children} /></label><label className="field-label">Infants<input className="form-input" name="infants" type="number" min="0" max="40" defaultValue={request.infants} /></label><label className="field-label">Rooms<input className="form-input" name="roomCount" type="number" min="1" max="50" defaultValue={request.roomCount ?? ''} /></label></div>
            <div className="request-form-grid"><label className="field-label">Child ages<input className="form-input" name="childAges" inputMode="numeric" defaultValue={request.childAges?.join(', ') ?? ''} placeholder="Comma-separated" /></label></div>
            <label className="field-label">Special requests<textarea className="form-input" name="specialRequests" maxLength="2000" defaultValue={request.specialRequests ?? ''} /></label>
            <label className="field-label">{needsExtension ? 'New response deadline (required: sellers need time to re-confirm)' : 'Extend response deadline (optional)'}<input className="form-input" name="responseDeadline" type="datetime-local" required={needsExtension} min={format(earliestDeadline, deadlineInputFormat)} max={format(addDays(now, deadlineLimits.maxDays), deadlineInputFormat)} /></label>
            <label className="field-label">Note to sellers (optional)<textarea className="form-input" name="note" maxLength="500" placeholder="For example: client added one adult and moved arrival by a day" /></label>
            <small className="table-secondary">Do not include traveller names, contact details or links.</small>
            {error && <p className="auth-error" role="alert">{error}</p>}
            <div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button type="submit" className="primary-button" disabled={saving}>{saving ? 'Saving...' : 'Save and notify sellers'}</button></div>
          </form>
        )}
      </section>
    </div>
  );
}

export function MessageThreadModal({ requestId, requestCode, sellerOrganizationId = '', peerName, onReport, onClose }) {
  const { data: reference } = useReferenceData();
  const [file, setFile] = useState(null);
  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    getRequestMessages(requestId, { sellerOrganizationId })
      .then((result) => active && setMessages(result.messages))
      .catch((requestError) => active && setError(requestError.message))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [requestId, sellerOrganizationId]);

  async function submit(event) {
    event.preventDefault();
    if ((!message.trim() && !file) || sending) return;
    setSending(true);
    setError('');
    try {
      const result = file
        ? await sendMessageAttachment(requestId, file, { body: message, sellerOrganizationId })
        : await sendRequestMessage(requestId, message, sellerOrganizationId);
      setMessages((current) => [...current, result.message]);
      setMessage('');
      setFile(null);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="modal message-modal" role="dialog" aria-modal="true" aria-labelledby="message-thread-title">
        <div className="modal-heading"><div><p className="eyebrow">REQUEST {requestCode}</p><h2 id="message-thread-title">Conversation with {peerName}</h2></div><button className="icon-button" aria-label="Close conversation" onClick={onClose}><X size={18} /></button></div>
        <div className="message-thread" aria-live="polite">
          {loading ? <SkeletonList rows={3} side={false} label="Loading conversation..." /> : messages.length ? messages.map((item) => <article className={`message-bubble ${item.isMine ? 'mine' : ''}`} key={item.id}><strong>{item.isMine ? 'You' : item.senderName}</strong><p>{item.body}</p>{item.attachments?.length > 0 && <AttachmentList attachments={item.attachments} />}<time>{new Date(item.createdAt).toLocaleString()}</time>{!item.isMine && onReport && <button className="text-button report-link" onClick={() => onReport(item)}><Flag size={12} />Report</button>}</article>) : <div className="empty-state"><MessageSquareText size={22} /><strong>No messages yet</strong><span>Ask a question about this request or offer.</span></div>}
        </div>
        <form className="message-compose" onSubmit={submit}>
          <label className="visually-hidden" htmlFor="marketplace-message">Message</label>
          <textarea id="marketplace-message" value={message} onChange={(event) => setMessage(event.target.value)} maxLength="4000" placeholder={file ? 'Optional note with the file' : 'Write a message about this request'} required={!file} />
          <div>
            <small>Keep traveler contact details and external links out of marketplace messages.</small>
            {file
              ? <span className="attachment-chip"><Paperclip size={13} />{file.name}<button type="button" className="icon-button" aria-label="Remove file" onClick={() => setFile(null)}><X size={13} /></button></span>
              : reference && <label className="secondary-button document-upload"><Paperclip size={14} />Attach file<input type="file" className="visually-hidden" accept={reference.limits.documentUpload.allowedMimeTypes.join(',')} onChange={(event) => { setFile(event.target.files[0] ?? null); event.target.value = ''; }} /></label>}
            <button className="primary-button" disabled={sending || (!message.trim() && !file)}>{sending ? 'Sending...' : 'Send message'}</button>
          </div>
        </form>
        {error && <p className="auth-error" role="alert">{error}</p>}
      </section>
    </div>
  );
}

export function formatOfferPrice(offer) {
  return offer.kind === 'hotel_room'
    ? `${formatMinor(offer.ratePerNightMinor, offer.currency)} / room / night`
    : formatMinor(offer.totalMinor, offer.currency);
}

function NegotiationForm({ offer, onSubmit, onCancel }) {
  const { data: reference } = useReferenceData();
  const [kind, setKind] = useState('revision_request');
  const [optionId, setOptionId] = useState('');
  const [price, setPrice] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const counter = kind === 'counter_offer';
  const option = offer.options?.find((item) => item.id === optionId);

  async function submit(event) {
    event.preventDefault();
    setError('');
    setSaving(true);
    const failure = await onSubmit({
      kind,
      message: message.trim() || null,
      offer_option_id: optionId || null,
      counter_price_minor: counter ? toMinorUnits(price, offer.currency) : null,
    });
    setSaving(false);
    if (failure) setError(failure);
  }

  return (
    <form className="award-confirm" onSubmit={submit}>
      <p className="modal-copy">Ask <strong>{offer.sellerName}</strong> to change this offer. The seller can revise it, accept your counter price, or decline. Each offer can be negotiated up to {reference?.limits.maxNegotiationRoundsPerOffer} times.</p>
      <div className="request-form-grid">
        <label className="field-label">Type<select className="form-select" value={kind} onChange={(event) => setKind(event.target.value)}>{reference?.negotiationKinds.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
        {offer.options?.length > 0 && <label className="field-label">Option<select className="form-select" value={optionId} onChange={(event) => setOptionId(event.target.value)}><option value="">{offer.optionLabel ?? 'Main option'}</option>{offer.options.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>}
        {counter && <label className="field-label">{offer.kind === 'hotel_room' ? `Counter rate per room, per night (${offer.currency})` : `Counter total price (${offer.currency})`}<input className="form-input" type="number" min="0.01" step="any" value={price} onChange={(event) => setPrice(event.target.value)} required /></label>}
      </div>
      <small className="table-secondary">Current price: {formatOfferPrice(option ? { ...offer, ...option } : offer)}</small>
      <label className="field-label">{counter ? 'Note to the seller (optional)' : 'What should the seller change?'}<textarea className="form-input" value={message} onChange={(event) => setMessage(event.target.value)} maxLength="1000" minLength={counter ? undefined : 5} required={!counter} placeholder="For example: client prefers a private guide on day two" /></label>
      <small className="table-secondary">Do not include contact details or links.</small>
      {error && <p className="auth-error" role="alert">{error}</p>}
      <div className="modal-actions"><button type="button" className="secondary-button" onClick={onCancel} disabled={saving}>Back</button><button type="submit" className="primary-button" disabled={saving}>{saving ? 'Sending...' : 'Send to seller'}</button></div>
    </form>
  );
}

function OfferOptionList({ offer, reference, canAward, onAward }) {
  if (!offer.options?.length) return null;
  return (
    <div className="offer-option-list">
      <small>Alternative options (same terms)</small>
      <ul>{offer.options.map((option) => {
        const details = offer.kind === 'hotel_room'
          ? [option.roomType, labelFor(reference?.mealPlans, option.mealPlan)]
          : [labelFor(reference?.hotelCategories, option.hotelCategory)];
        return (
          <li key={option.id}>
            <span><strong>{option.label}</strong> {[...details, option.notes].filter(Boolean).join(' / ')}</span>
            <span>{option.comparisonTotalMinor != null ? formatMinor(option.comparisonTotalMinor, offer.comparisonCurrency) : formatOfferPrice({ ...offer, ...option })}{option.comparisonPerTravellerMinor != null ? ` (${formatMinor(option.comparisonPerTravellerMinor, offer.comparisonCurrency)} per traveller)` : ''}</span>
            {canAward && <button className="secondary-button" disabled={offer.needsReconfirmation} onClick={() => onAward(option)}>Award this option</button>}
          </li>
        );
      })}</ul>
    </div>
  );
}
