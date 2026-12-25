/**
 * Skeleton placeholders. Each one keeps the shape of the content it replaces so nothing jumps
 * when data arrives. A SkeletonRegion is announced as busy with a visually hidden label; the
 * shapes themselves are hidden from assistive technology.
 */

const widths = ['72%', '54%', '86%', '63%', '78%', '48%', '68%', '58%'];
const widthAt = (index, offset = 0) => widths[(index + offset) % widths.length];

export function Skeleton({ className = '', width, height, radius, style }) {
  return <span className={`skeleton ${className}`} style={{ width, height, borderRadius: radius, ...style }} />;
}

export function SkeletonLine({ width = '100%', size = '' }) {
  return <Skeleton className={`skeleton-line ${size}`} width={width} />;
}

export function SkeletonAvatar({ size = 34, round = false }) {
  return <Skeleton className={`skeleton-avatar ${round ? 'round' : ''}`} width={size} height={size} />;
}

export function SkeletonText({ lines = 3 }) {
  return <span className="skeleton-stack">{Array.from({ length: lines }, (_, index) => <SkeletonLine key={index} width={index === lines - 1 ? '45%' : widthAt(index, 2)} size={index === 0 ? 'lg' : ''} />)}</span>;
}

/** Busy region wrapper: keeps the loading text for screen readers and hides the shapes. */
export function SkeletonRegion({ label = 'Loading...', className = '', children }) {
  // label={false}: nested inside another busy region, so only the shapes render.
  if (label === false) return <div className={className} aria-hidden="true">{children}</div>;
  return (
    <div className={`skeleton-region ${className}`} role="status" aria-busy="true" aria-live="polite">
      <span className="visually-hidden">{label}</span>
      <div aria-hidden="true">{children}</div>
    </div>
  );
}

/**
 * Table rows. `columns` are CSS grid tracks; the first column shows an avatar and two lines,
 * column `pill` (default: the last; false for none) shows a status pill and columns listed in
 * `hideOnSmall` disappear on phones, matching the tables' own responsive rules.
 */
export function SkeletonTable({ rows = 5, columns = ['minmax(160px, 2fr)', '1fr', '1fr', '.7fr', '.8fr'], avatar = true, pill = columns.length - 1, hideOnSmall = [], label, className = '' }) {
  const visible = columns.filter((_, index) => !hideOnSmall.includes(index));
  return (
    <SkeletonRegion label={label} className={className}>
      <div className="skeleton-table" style={{ '--skeleton-cols': columns.join(' '), '--skeleton-cols-sm': visible.join(' ') }}>
        <div className="skeleton-table-head">
          {columns.map((_, index) => <span key={index} className={hideOnSmall.includes(index) ? 'skeleton-hide-sm' : ''}><SkeletonLine width={index === 0 ? '38%' : '52%'} size="sm" /></span>)}
        </div>
        {Array.from({ length: rows }, (_, row) => (
          <div className="skeleton-table-row" key={row}>
            {columns.map((_, index) => (
              <span key={index} className={`skeleton-cell ${hideOnSmall.includes(index) ? 'skeleton-hide-sm' : ''}`}>
                {index === 0 ? <>
                  {avatar && <SkeletonAvatar size={38} />}
                  <span className="skeleton-stack"><SkeletonLine width={widthAt(row)} size="lg" /><SkeletonLine width={widthAt(row, 3)} size="sm" /></span>
                </> : index === pill ? <Skeleton className="skeleton-pill" /> : (
                  <span className="skeleton-stack"><SkeletonLine width={widthAt(row, index)} /><SkeletonLine width={widthAt(row, index + 4)} size="sm" /></span>
                )}
              </span>
            ))}
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}

/** Stacked rows such as seller requests, recent offers, notifications or review queues. */
export function SkeletonList({ rows = 3, avatar = true, side = true, lines = 2, label, className = '' }) {
  return (
    <SkeletonRegion label={label} className={className}>
      {Array.from({ length: rows }, (_, row) => (
        <div className="skeleton-list-row" key={row}>
          {avatar && <SkeletonAvatar size={36} />}
          <span className="skeleton-stack">
            <SkeletonLine width={widthAt(row)} size="lg" />
            {Array.from({ length: lines - 1 }, (_, line) => <SkeletonLine key={line} width={widthAt(row, line + 3)} size="sm" />)}
          </span>
          {side && <span className="skeleton-side"><SkeletonLine width="72px" /><Skeleton className="skeleton-pill" /></span>}
        </div>
      ))}
    </SkeletonRegion>
  );
}

/** Mirrors the metric strip: label, big number, note. */
export function SkeletonMetricStrip({ count = 4, label = 'Loading metrics...' }) {
  return (
    <SkeletonRegion label={label}>
      <div className="skeleton-metric-strip" style={{ '--skeleton-count': count }}>
        {Array.from({ length: count }, (_, index) => (
          <div className="skeleton-metric" key={index}>
            <SkeletonLine width={widthAt(index, 1)} size="sm" />
            <SkeletonLine width="38%" size="xl" />
            <SkeletonLine width={widthAt(index, 5)} size="sm" />
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}

export function SkeletonCard({ lines = 3 }) {
  return (
    <div className="skeleton-card">
      <SkeletonLine width="55%" size="lg" />
      <SkeletonLine width="35%" size="xl" />
      <SkeletonText lines={lines} />
      <Skeleton height={34} />
    </div>
  );
}

export function SkeletonCardGrid({ count = 3, lines = 3, label }) {
  return (
    <SkeletonRegion label={label}>
      <div className="skeleton-card-grid">{Array.from({ length: count }, (_, index) => <SkeletonCard key={index} lines={lines} />)}</div>
    </SkeletonRegion>
  );
}
