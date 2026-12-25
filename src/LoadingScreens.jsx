import { Skeleton, SkeletonLine, SkeletonList, SkeletonMetricStrip, SkeletonRegion, SkeletonTable } from './Skeleton.jsx';

/** Page body placeholder: heading, metric strip and a table, used while a lazy page loads. */
export function PageSkeleton({ label = 'Loading...' }) {
  return (
    <SkeletonRegion label={label} className="page-skeleton">
      <SkeletonMetricStrip label={false} />
      <section className="surface-section full-section">
        <div className="section-heading"><span className="skeleton-stack" style={{ maxWidth: 220 }}><SkeletonLine width="40%" size="sm" /><SkeletonLine width="80%" size="lg" /></span></div>
        <SkeletonTable rows={5} label={false} hideOnSmall={[1, 2, 3]} />
      </section>
    </SkeletonRegion>
  );
}

/** Full-screen placeholder shaped like the workspace shell (sidebar, topbar, page). */
export function ShellSkeleton({ label = 'Loading...' }) {
  return (
    <main className="shell-skeleton" aria-busy="true">
      <div role="status" aria-live="polite" className="visually-hidden">{label}</div>
      <div className="shell-skeleton-side" aria-hidden="true">
        <span className="shell-skeleton-brand"><Skeleton width={37} height={37} radius={11} /><span className="skeleton-stack"><SkeletonLine width="80%" /><SkeletonLine width="50%" size="sm" /></span></span>
        <Skeleton height={54} radius={8} className="shell-skeleton-switcher" />
        {Array.from({ length: 7 }, (_, index) => <span className="shell-skeleton-nav" key={index}><Skeleton width={18} height={18} radius={5} /><SkeletonLine width={`${50 + ((index * 17) % 35)}%`} /></span>)}
      </div>
      <div className="shell-skeleton-main" aria-hidden="true">
        <div className="shell-skeleton-top"><SkeletonLine width="180px" /><span className="shell-skeleton-actions"><Skeleton width={90} height={22} radius={6} /><Skeleton width={34} height={34} radius={8} /></span></div>
        <div className="page-wrap">
          <div className="page-heading"><span className="skeleton-stack" style={{ maxWidth: 340 }}><SkeletonLine width="45%" size="sm" /><SkeletonLine width="90%" size="xl" /><SkeletonLine width="70%" /></span></div>
          <PageSkeleton label={false} />
        </div>
      </div>
    </main>
  );
}

/** Shown over the page while the offers for a request load, before the comparison opens. */
export function ComparisonSkeleton() {
  return (
    <div className="modal-backdrop">
      <div className="modal comparison-modal skeleton-modal">
        <SkeletonRegion label="Loading offers...">
          <div className="skeleton-modal">
            <span className="skeleton-stack" style={{ maxWidth: 260 }}><SkeletonLine width="40%" size="sm" /><SkeletonLine width="85%" size="xl" /></span>
            <SkeletonLine width="70%" />
            <SkeletonList rows={3} label={false} />
          </div>
        </SkeletonRegion>
      </div>
    </div>
  );
}
