import { useEffect, useState } from 'react';
import { ArrowDownUp, ArrowUpRight, BadgeCheck, ChevronRight, Copy, Building2, Clock3, FileText, Globe2, MapPin, MessageSquareText, Plus, Search, Star, UsersRound, X } from 'lucide-react';
import { routeText } from './LeadDestinations.jsx';
import { DeadlineCountdown } from './RequestResponses.jsx';
import { listMarketplaceSuppliers, listPreferredSuppliers, setPreferredSupplier } from './api.js';
import { OfferPrice } from './useDisplayCurrency.jsx';
import { SkeletonList, SkeletonMetricStrip, SkeletonTable } from './Skeleton.jsx';
import { CountUp } from './CountUp.jsx';

export function NotificationPopover({ notifications, unreadCount, loading, onClose, onRead, onReadAll }) {
  return (
    <section className="notification-popover" aria-label="Notifications">
      <header><div><strong>Notifications</strong><small>{unreadCount} unread</small></div><button className="icon-button" aria-label="Close notifications" onClick={onClose}><X size={16} /></button></header>
      {unreadCount > 0 && <button className="notification-read-all" onClick={onReadAll}>Mark all as read</button>}
      <div className="notification-list">
        {loading ? <SkeletonList rows={4} avatar={false} side={false} lines={3} label="Loading notifications..." /> : notifications.length ? notifications.map((notification) => <button className={`notification-item ${notification.readAt ? 'read' : 'unread'}`} key={notification.id} onClick={() => !notification.readAt && onRead(notification)}><span className="notification-dot" /><span><strong>{notification.title}</strong><small>{notification.message}</small><time>{new Date(notification.createdAt).toLocaleString()}</time></span></button>) : <div className="notification-empty">No notifications yet.</div>}
      </div>
    </section>
  );
}

export function pageSubtitle(page, role) {
  if (page === 'Security') return 'Manage authenticator sign-in and recovery codes.';
  if (page === 'Integrations') return 'Send marketplace events to your CRM as signed webhooks.';
  if (page === 'Billing') return 'Your plan, credits, featured listing, payments and GST invoices.';
  if (page === 'Reports') return 'Track response, awards and savings against your request budgets.';
  if (page === 'Performance') return role === 'hotelier'
    ? 'Track property win rate, average nightly rate won, response time and verified reviews.'
    : 'Review offer outcomes, response speed, loss reasons and verified ratings.';
  if (page === 'Verification') return 'Upload business documents so sellers see your agency as verified.';
  if (page === 'Bookings') return role === 'agency'
    ? 'Confirm awarded offers, share guest details and track seller confirmations.'
    : 'Won bookings, guest details shared by the agency and your confirmations.';
  if (role === 'dmc') {
    if (page === 'Matching requests') return 'Destination opportunities matched to your coverage.';
    if (page === 'My offers') return 'Track your submitted prices and response status.';
    return 'Manage your destination profile and verification.';
  }
  if (role === 'hotelier') {
    if (page === 'Booking requests') return 'Review room requirements and send availability-backed quotes.';
    if (page === 'Properties') return 'Manage your public property details and verification.';
    return 'Review and maintain room inventory by date.';
  }
  if (page === 'Requests') return 'Plan, publish and track your destination requests.';
  if (page === 'Offers') return 'Keep every seller response in view.';
  return 'Your verified destination specialists.';
}

export function Overview({ requests, offers, loading, onOpenRequests, onOpenOffers, onOpenRequest }) {
  const openRequests = requests.filter((request) => request.status === 'open').length;
  const drafts = requests.filter((request) => request.status === 'draft').length;
  const awarded = requests.filter((request) => request.status === 'awarded').length;
  const offerCount = requests.reduce((total, request) => total + Number(request.offers ?? 0), 0);
  const recentOffers = offers.slice(0, 3).map((offer) => ({
    seller: offer.sellerName,
    destination: offer.destination,
    request: offer.requestCode,
    amount: <OfferPrice offer={offer} />,
    received: new Date(offer.createdAt).toLocaleDateString(),
    tag: offer.status,
    initials: (offer.sellerName ?? 'S').split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase(),
    color: 'blue',
  }));
  return (
    <>
      {loading && !requests.length ? <SkeletonMetricStrip label="Loading workspace summary..." /> : <section className="metric-strip" aria-label="Workspace summary">
        <Metric label="Open requests" value={String(openRequests).padStart(2, '0')} note="Published by your agency" icon={FileText} />
        <Metric label="Verified offers" value={String(offerCount).padStart(2, '0')} note="From eligible sellers" icon={MessageSquareText} accent="teal" />
        <Metric label="Drafts" value={String(drafts).padStart(2, '0')} note="Not visible to sellers" icon={Clock3} />
        <Metric label="Awarded" value={String(awarded).padStart(2, '0')} note="Booking confirmation pending" icon={ArrowDownUp} />
      </section>}

      <div className="overview-grid">
        <section className="surface-section requests-section">
          <div className="section-heading"><div><p className="eyebrow">YOUR PIPELINE</p><h2>Requests in motion</h2></div><button className="text-button" onClick={onOpenRequests}>All requests <ChevronRight size={15} /></button></div>
          {loading ? <SkeletonTable rows={4} columns={['minmax(150px, 2fr)','1.2fr','.8fr','.6fr','.9fr']} hideOnSmall={[1, 2, 3]} label="Loading requests..." /> : requests.length ? <RequestTable requests={requests.slice(0, 4)} compact onOpenRequest={onOpenRequest} /> : <div className="empty-state"><FileText size={22} /><strong>No requests yet</strong><span>Create your first destination request.</span></div>}
        </section>
        <section className="surface-section offers-section">
          <div className="section-heading"><div><p className="eyebrow">LATEST RESPONSES</p><h2>Recent offers</h2></div><button className="icon-button" aria-label="View all offers" onClick={onOpenOffers}><ArrowUpRight size={17} /></button></div>
          <div className="recent-offers">{loading && !offers.length ? <SkeletonList rows={3} label="Loading offers..." /> : recentOffers.length ? recentOffers.map((offer) => <OfferRow key={`${offer.seller}-${offer.request}`} offer={offer} compact />) : <div className="empty-state compact-empty">No verified offers received.</div>}</div>
          <button className="offers-link" onClick={onOpenOffers}>Review all offers <ArrowUpRight size={15} /></button>
        </section>
      </div>

      <section className="market-note"><div className="market-note-icon"><Globe2 size={20} /></div><div><strong>Private by default</strong><span>Only verified, matched sellers can see published requests.</span></div><button className="text-button" onClick={onOpenRequests}>View requests <ArrowUpRight size={15} /></button></section>
    </>
  );
}

function Metric({ label, value, note, icon: Icon, accent }) {
  return (
    <div className="metric">
      <div className="metric-top"><span>{label}</span><Icon size={17} className={accent === 'teal' ? 'metric-icon teal' : 'metric-icon'} strokeWidth={1.8} /></div>
      <strong><CountUp value={value} /></strong>
      <small>{note}</small>
    </div>
  );
}

export function RequestWorkspace({ requests, loading, query, setQuery, statusFilter, setStatusFilter, onCreate, onCloneRequest, onOpenRequest, onExtendDeadline, onCancelRequest }) {
  const filters = [{ label: 'All requests', value: 'all' }, { label: 'Open', value: 'open' }, { label: 'Closed', value: 'closed' }, { label: 'Awarded', value: 'awarded' }, { label: 'Booked', value: 'booked' }, { label: 'Expired', value: 'expired' }, { label: 'Draft', value: 'draft' }];
  return (
    <section className="surface-section full-section">
      <div className="section-heading request-list-heading">
        <div><p className="eyebrow">AGENCY PIPELINE</p><h2>All requests <span className="heading-count">{requests.length}</span></h2></div>
      </div>
      <div className="table-toolbar">
        <div className="filter-tabs" role="group" aria-label="Filter requests by status">
          {filters.map((filter) => <button key={filter.value} className={statusFilter === filter.value ? 'selected' : ''} onClick={() => setStatusFilter(filter.value)}>{filter.label}</button>)}
        </div>
        <label className="search-field"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search requests" aria-label="Search requests" /></label>
      </div>
      {loading ? <SkeletonTable rows={6} columns={['minmax(170px, 2fr)','1.2fr','.8fr','.6fr','.9fr']} hideOnSmall={[1, 2, 3]} label="Loading requests..." /> : requests.length ? <RequestTable requests={requests} onOpenRequest={onOpenRequest} onCloneRequest={onCloneRequest} onExtendDeadline={onExtendDeadline} onCancelRequest={onCancelRequest} /> : <div className="empty-state"><FileText size={24} /><strong>No requests match</strong><span>Try another status or create a request.</span><button className="text-button" onClick={onCreate}><Plus size={15} />Create request</button></div>}
    </section>
  );
}

function RequestTable({ requests, compact = false, onOpenRequest, onCloneRequest, onExtendDeadline, onCancelRequest }) {
  return (
    <div className={`table-scroll ${compact ? 'compact-table' : ''}`}>
      <table className="request-table">
        <thead><tr><th>DESTINATION</th><th>TRAVEL DATES</th><th>TRAVELERS</th><th>OFFERS</th><th>STATUS</th><th><span className="visually-hidden">Open request</span></th></tr></thead>
        <tbody>
          {requests.map((request) => (
            <tr key={request.id}>
              <td><div className="destination-cell">
                {request.image ? <img src={request.image} alt="" loading="lazy" /> : <span className="destination-placeholder"><MapPin size={16} /></span>}
                <span><strong>{request.destinations?.length > 1 ? routeText(request.destinations) : request.destination}</strong><small>{request.requestCode ?? request.id} <span className="dot-separator">/</span> {request.country ?? request.destinationCountry}</small></span>
              </div></td>
              <td><span className="table-primary">{request.dates}</span><small className="table-secondary">{request.deadline}</small></td>
              <td><span className="table-primary">{request.travelers}</span></td>
              <td><span className="offer-count">{Number(request.offers ?? 0).toString().padStart(2, '0')}</span><small className="table-secondary">responses</small></td>
              <td><span className={`status-pill ${request.lifecycleStatus ?? request.status}`}><i />{(request.lifecycleStatus ?? request.status)[0].toUpperCase()}{(request.lifecycleStatus ?? request.status).slice(1)}</span>{request.status === 'open' && !compact && <DeadlineCountdown deadline={request.responseDeadline} />}</td>
              <td className="request-row-actions">{onCloneRequest && <button className="icon-button" aria-label={`Copy ${request.destination} request`} title="Copy request to a new draft" onClick={() => onCloneRequest(request)}><Copy size={15} /></button>}{onExtendDeadline && request.status === 'open' && <button className="icon-button" aria-label={`Extend deadline for ${request.requestCode}`} title="Extend response deadline" onClick={() => onExtendDeadline(request)}><Clock3 size={15} /></button>}{onCancelRequest && ['draft', 'open', 'closed'].includes(request.status) && <button className="icon-button" aria-label={`Cancel ${request.requestCode}`} title="Cancel request" onClick={() => onCancelRequest(request)}><X size={15} /></button>}<button className="icon-button row-open" aria-label={`Open ${request.destination} request`} onClick={() => onOpenRequest?.(request)}><ArrowUpRight size={16} /></button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function OfferWorkspace({ offers, onCompare }) {
  const [sort, setSort] = useState('newest');
  const sortedOffers = [...offers].sort((left, right) => {
    if (sort === 'seller') return left.sellerName.localeCompare(right.sellerName);
    if (sort === 'expiry') return new Date(left.validityUntil) - new Date(right.validityUntil);
    return new Date(right.createdAt) - new Date(left.createdAt);
  });

  return (
    <section className="surface-section full-section">
      <div className="section-heading request-list-heading">
        <div><p className="eyebrow">SELLER RESPONSES</p><h2>Offers received <span className="heading-count">{offers.length}</span></h2></div>
        <label className="offer-sort-control"><span>Sort</span><select className="form-select" value={sort} onChange={(event) => setSort(event.target.value)}><option value="newest">Newest</option><option value="expiry">Validity ending soon</option><option value="seller">Seller name</option></select></label>
      </div>
      <div className="offer-list-head"><span>SELLER</span><span>REQUEST</span><span>OFFER PRICE</span><span>RECEIVED</span><span>STATUS</span><span /></div>
      <div className="offer-list">
        {sortedOffers.map((offer) => (
          <div className="offer-list-row" key={offer.id}>
            <div className="seller-cell"><span className="seller-avatar blue">{offer.sellerName.split(/\s+/).map((part) => part[0]).slice(0, 2).join('')}</span><span><strong>{offer.sellerName}</strong><small><BadgeCheck size={13} />Verified seller</small></span></div>
            <div><strong>{offer.destination}</strong><small>{offer.requestCode}</small></div>
            <div className="offer-price"><strong><OfferPrice offer={offer} /></strong><small>{offer.kind === 'hotel_room' ? `${offer.roomType} / ${offer.mealPlan ?? 'meal plan flexible'}` : 'total package'}</small></div>
            <span className="received-time">{new Date(offer.createdAt).toLocaleDateString()}</span>
            <span className="offer-highlight">{offer.status}</span>
            <button className="secondary-button review-button" onClick={() => onCompare(offer)}>Compare <ArrowUpRight size={14} /></button>
          </div>
        ))}
      </div>
      {offers.length === 0 && <div className="empty-state"><MessageSquareText size={23} /><strong>No offers received</strong><span>Verified seller offers will appear here.</span></div>}
      <p className="privacy-note"><Globe2 size={15} />Seller rank and comparisons are private to your agency workspace.</p>
    </section>
  );
}

function OfferRow({ offer, compact }) {
  return (
    <div className={`offer-row ${compact ? 'compact' : ''}`}>
      <span className={`seller-avatar ${offer.color}`}>{offer.initials}</span>
      <div className="offer-row-main"><strong>{offer.seller}</strong><small>{offer.destination} <span className="dot-separator">/</span> {offer.received}</small></div>
      <div className="offer-row-price"><strong>{offer.amount}</strong><small>{offer.tag}</small></div>
    </div>
  );
}

export function SupplierWorkspace() {
  const [search, setSearch] = useState('');
  const [country, setCountry] = useState('');
  const [page, setPage] = useState(0);
  const [showFavorites, setShowFavorites] = useState(false);
  const [directory, setDirectory] = useState({ suppliers: [], pagination: { limit: 25, offset: 0, total: 0 } });
  const [favoriteCount, setFavoriteCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [favoriteBusy, setFavoriteBusy] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    (showFavorites
      ? listPreferredSuppliers().then((result) => ({ suppliers: result.suppliers.map((supplier) => ({ ...supplier, verified: supplier.isEligible, isFavorite: true })), pagination: { limit: 25, offset: 0, total: result.suppliers.length } }))
      : listMarketplaceSuppliers({ search, country, limit: 25, offset: page * 25 }))
      .then((result) => {
        if (active) {
          setDirectory(result);
          setError('');
        }
      })
      .catch((requestError) => active && setError(requestError.message))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [search, country, page, showFavorites]);

  useEffect(() => {
    let active = true;
    listPreferredSuppliers().then((result) => active && setFavoriteCount(result.suppliers.length)).catch(() => {});
    return () => { active = false; };
  }, [directory.suppliers]);

  async function togglePreferred(supplier) {
    setFavoriteBusy(supplier.organizationId);
    setError('');
    try {
      await setPreferredSupplier(supplier.organizationId, !supplier.isFavorite);
      if (showFavorites && supplier.isFavorite) {
        setDirectory((current) => ({ ...current, suppliers: current.suppliers.filter((item) => item.organizationId !== supplier.organizationId), pagination: { ...current.pagination, total: Math.max(0, current.pagination.total - 1) } }));
      } else {
        setDirectory((current) => ({ ...current, suppliers: current.suppliers.map((item) => item.organizationId === supplier.organizationId ? { ...item, isFavorite: !supplier.isFavorite } : item) }));
      }
      const updated = await listPreferredSuppliers();
      setFavoriteCount(updated.suppliers.length);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setFavoriteBusy('');
    }
  }

  const suppliers = directory.suppliers;
  const total = directory.pagination.total;

  return (
    <section className="surface-section full-section">
      <div className="section-heading request-list-heading">
        <div><p className="eyebrow">DESTINATION PARTNERS</p><h2>{showFavorites ? 'Preferred suppliers' : 'Verified supplier directory'} <span className="heading-count">{showFavorites ? favoriteCount : total}</span></h2></div>
      </div>
      <div className="request-toolbar">
        <label className="search-field"><Search size={16} /><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder="Search company or destination" aria-label="Search suppliers" /></label>
        <label className="supplier-country-filter"><span>Country</span><input className="form-input" value={country} onChange={(event) => { setCountry(event.target.value.toUpperCase().slice(0, 2)); setPage(0); }} placeholder="ISO code" aria-label="Filter by country code" maxLength="2" /></label>
        <label className="preferred-filter"><input type="checkbox" checked={showFavorites} onChange={(event) => { setShowFavorites(event.target.checked); setPage(0); }} />Preferred only</label>
      </div>
      {error && <div className="auth-error" role="alert">{error}</div>}
      <div className="supplier-grid">
        {suppliers.map((supplier) => (
          <article className="supplier-row" key={supplier.organizationId}>
            <span className="supplier-avatar blue"><Building2 size={20} /></span>
            <div className="supplier-info"><div className="supplier-title"><strong>{supplier.name}{supplier.isFavorite && <em className="preferred-label">Preferred</em>}</strong>{supplier.verified ? <span className="verified-mark" title="Verified supplier"><BadgeCheck size={15} /></span> : <span className="supplier-unavailable">Unavailable</span>}</div><span><MapPin size={13} />{supplier.propertyCity ? `${supplier.propertyCity}, ` : ''}${supplier.countryCode}</span><small>{supplier.type === 'dmc' ? `Coverage: ${supplier.coverageDestinations.join(', ') || 'Not specified'}` : 'Hotel partner'}</small></div>
            <button className={`icon-button supplier-favorite-button ${supplier.isFavorite ? 'is-favorite' : ''}`} aria-label={`${supplier.isFavorite ? 'Remove' : 'Add'} ${supplier.name} ${supplier.isFavorite ? 'from' : 'to'} preferred suppliers`} title={supplier.isFavorite ? 'Remove preferred supplier' : 'Save as preferred supplier'} disabled={favoriteBusy === supplier.organizationId} onClick={() => togglePreferred(supplier)}><Star size={16} fill={supplier.isFavorite ? 'currentColor' : 'none'} /></button>
          </article>
        ))}
      </div>
      {!loading && suppliers.length === 0 && <div className="empty-state"><UsersRound size={23} /><strong>{showFavorites ? 'No preferred suppliers yet' : 'No verified suppliers found'}</strong><span>{showFavorites ? 'Save a supplier from the directory to find it here and invite it faster.' : 'Try another destination or check back as partners complete verification.'}</span></div>}
      {loading && <SkeletonList rows={5} side={false} label="Loading verified suppliers..." />}
      <div className="supplier-pagination"><span>{total ? `${directory.pagination.offset + 1}-${Math.min(directory.pagination.offset + suppliers.length, total)} of ${total}` : '0 suppliers'}</span><div><button className="secondary-button" disabled={page === 0 || loading} onClick={() => setPage((current) => Math.max(0, current - 1))}>Previous</button><button className="secondary-button" disabled={loading || (page + 1) * 25 >= total} onClick={() => setPage((current) => current + 1)}>Next</button></div></div>
    </section>
  );
}
