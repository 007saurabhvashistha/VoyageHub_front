import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Award, BedDouble, Clock3, RefreshCw, Star, TrendingDown, Trophy } from 'lucide-react';
import { getAgencyReport, getHotelierPerformance, getSellerPerformance } from './api.js';
import { formatMinor } from './money.js';
import { SkeletonList, SkeletonMetricStrip, SkeletonRegion } from './Skeleton.jsx';
import { CountUp } from './CountUp.jsx';

function metricValue(value, suffix = '') {
  return value == null ? '—' : `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(value)}${suffix}`;
}

function Metric({ label, value, detail, icon: Icon }) {
  return <div className="metric">
    <div className="metric-top"><span>{label}</span><Icon className="metric-icon teal" size={15} /></div>
    <strong><CountUp value={value} /></strong>
    <small>{detail}</small>
  </div>;
}

const EMPTY_RANGE = { from: '', to: '' };

function loadReport(role, range) {
  if (role === 'agency') return getAgencyReport(range);
  if (role === 'hotelier') return getHotelierPerformance(range);
  return getSellerPerformance(range);
}

export function ReportsWorkspace({ role }) {
  // range is what the date inputs show; appliedRange is what the report was requested for.
  const [range, setRange] = useState(EMPTY_RANGE);
  const [appliedRange, setAppliedRange] = useState(EMPTY_RANGE);
  const [rangeRole, setRangeRole] = useState(role);
  const isAgency = role === 'agency';
  const isHotelier = role === 'hotelier';

  // A role switch starts again from the default (unbounded) range.
  if (rangeRole !== role) {
    setRangeRole(role);
    setRange(EMPTY_RANGE);
    setAppliedRange(EMPTY_RANGE);
  }

  // Keyed by role and range, so a slow response for an earlier role or range never replaces the current one.
  const reportQuery = useQuery({
    queryKey: ['reports', role, appliedRange.from, appliedRange.to],
    queryFn: () => loadReport(role, appliedRange),
    staleTime: 0,
    // Keep showing the previous range's figures while a new range loads, but never another role's.
    placeholderData: (previous, previousQuery) => previousQuery?.queryKey[1] === role ? keepPreviousData(previous) : undefined,
  });
  const metrics = reportQuery.data?.metrics ?? null;
  const loading = reportQuery.isPending;
  const busy = reportQuery.isFetching;
  const error = (!busy && reportQuery.error?.message) || '';

  function submit(event) {
    event.preventDefault();
    const nextRange = { from: event.currentTarget.elements.from.value, to: event.currentTarget.elements.to.value };
    if (nextRange.from === appliedRange.from && nextRange.to === appliedRange.to) reportQuery.refetch();
    else setAppliedRange(nextRange);
  }

  const eyebrow = isAgency ? 'AGENCY REPORTS' : isHotelier ? 'HOTELIER PERFORMANCE' : 'SELLER PERFORMANCE';
  const title = isAgency ? 'Marketplace results' : isHotelier ? 'Property conversion & rates' : 'Offer outcomes';

  return <section className="surface-section full-section reports-panel">
    <div className="section-heading request-list-heading"><div><p className="eyebrow">{eyebrow}</p><h2>{title}</h2></div>
      <form className="report-range-form" onSubmit={submit}>
        <label>From<input type="date" name="from" value={range.from} onChange={(event) => setRange((current) => ({ ...current, from: event.target.value }))} /></label>
        <label>To<input type="date" name="to" value={range.to} onChange={(event) => setRange((current) => ({ ...current, to: event.target.value }))} /></label>
        <button className="secondary-button" disabled={busy}><RefreshCw size={14} />Apply</button>
      </form>
    </div>
    {error && <div className="auth-error" role="alert">{error}</div>}
    {loading ? <SkeletonRegion label="Loading report..."><SkeletonMetricStrip label={false} /><SkeletonList rows={3} avatar={false} label={false} /></SkeletonRegion> : metrics && <>
      {isAgency ? <>
        <div className="report-metric-strip">
          <Metric label="Published requests" value={metricValue(metrics.requestsCount)} detail="In the selected period" icon={Award} />
          <Metric label="Offers received" value={metricValue(metrics.offersReceived)} detail={`${metrics.respondedRequests} requests received a response`} icon={Trophy} />
          <Metric label="Award rate" value={metricValue(metrics.awardRatePercent, '%')} detail="Requests with an active award" icon={Trophy} />
          <Metric label="First response" value={metricValue(metrics.responseTimeMinutes, ' min')} detail="Average from publish to first offer" icon={Clock3} />
        </div>
        <div className="report-supporting-data"><div className="section-heading"><div><p className="eyebrow">BUDGET SAVINGS</p><h3>Below-budget awards</h3></div></div>
          {metrics.savingsByCurrency.length ? <div className="report-breakdown">{metrics.savingsByCurrency.map((item) => <div key={item.currency}><span>{item.currency} / {item.requestCount} requests</span><strong>{formatMinor(Number(item.totalMinor), item.currency)}</strong></div>)}</div> : <div className="empty-state">No comparable awards below the request budget in this period.</div>}
        </div>
      </> : isHotelier ? <>
        <div className="report-metric-strip">
          <Metric label="Decided offers" value={metricValue(metrics.decidedOffers)} detail="Accepted or not selected" icon={Award} />
          <Metric label="Win rate" value={metricValue(metrics.winRatePercent, '%')} detail={`${metrics.wins} awarded bookings`} icon={Trophy} />
          <Metric
            label="Average rate won"
            value={metrics.averageRateWonMinor != null ? formatMinor(metrics.averageRateWonMinor, metrics.averageRateWonCurrency) : '—'}
            detail={metrics.averageRateWonMinor != null ? 'Average nightly rate won' : 'No won rates in period'}
            icon={BedDouble}
          />
          <Metric label="Response time" value={metricValue(metrics.responseTimeMinutes, ' min')} detail="Average from publish to quote" icon={Clock3} />
          <Metric label="Average rating" value={metricValue(metrics.averageRating)} detail={`${metrics.ratingCount} verified reviews`} icon={Star} />
        </div>
        <div className="report-supporting-data"><div className="section-heading"><div><p className="eyebrow">WON NIGHTLY RATES</p><h3>Average won rate by currency</h3></div></div>
          {metrics.averageRateWonByCurrency?.length ? <div className="report-breakdown">{metrics.averageRateWonByCurrency.map((item) => <div key={item.currency}><span><BedDouble size={14} />{item.currency} / {item.wonCount} won booking{item.wonCount === 1 ? '' : 's'} ({item.totalRoomNights} room night{item.totalRoomNights === 1 ? '' : 's'})</span><strong>{formatMinor(item.averageRateMinor, item.currency)} / night</strong></div>)}</div> : <div className="empty-state">No won room rates in this period.</div>}
        </div>
        <div className="report-supporting-data"><div className="section-heading"><div><p className="eyebrow">LOST OFFERS</p><h3>Reasons for not being selected</h3></div></div>
          {metrics.lostReasons?.length ? <div className="report-breakdown">{metrics.lostReasons.map((item) => <div key={item.reason}><span><TrendingDown size={14} />{item.reason}</span><strong>{item.count}</strong></div>)}</div> : <div className="empty-state">No lost-offer reasons in this period.</div>}
        </div>
      </> : <>
        <div className="report-metric-strip">
          <Metric label="Decided offers" value={metricValue(metrics.decidedOffers)} detail="Accepted or not selected" icon={Award} />
          <Metric label="Win rate" value={metricValue(metrics.winRatePercent, '%')} detail={`${metrics.wins} awarded offers`} icon={Trophy} />
          <Metric label="Response time" value={metricValue(metrics.responseTimeMinutes, ' min')} detail="Average from publish to offer" icon={Clock3} />
          <Metric label="Average rating" value={metricValue(metrics.averageRating)} detail={`${metrics.ratingCount} verified reviews`} icon={Star} />
        </div>
        <div className="report-supporting-data"><div className="section-heading"><div><p className="eyebrow">LOST OFFERS</p><h3>Reasons for not being selected</h3></div></div>
          {metrics.lostReasons.length ? <div className="report-breakdown">{metrics.lostReasons.map((item) => <div key={item.reason}><span><TrendingDown size={14} />{item.reason}</span><strong>{item.count}</strong></div>)}</div> : <div className="empty-state">No lost-offer reasons in this period.</div>}
        </div>
      </>}
    </>}
  </section>;
}