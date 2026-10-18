import { useEffect, useState } from 'react';
import { Ban, Flag, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { listAdminOrganizations, listAdminReports, openAdminSupportView, reinstateOrganization, resolveAdminReport, suspendOrganization } from './api.js';
import { formatMinor } from './money.js';
import { labelFor, useReferenceData } from './referenceData.js';

function SupportViewSnapshot({ snapshot, onClose }) {
  return <section className="support-view-panel" aria-label={`Read-only support view for ${snapshot.organization.name}`}>
    <div className="support-view-heading"><div><strong>Read-only support view</strong><span>Access is audited. Uploaded verification documents and account credentials are not included.</span></div><button className="text-button" onClick={onClose}>Close view</button></div>
    <div className="support-view-section"><h3>Organization members</h3>{snapshot.members.length ? <ul>{snapshot.members.map((member, index) => <li key={`${member.name}-${index}`}>{member.name} · {member.role} · joined {new Date(member.joinedAt).toLocaleDateString()}</li>)}</ul> : <p>No members found.</p>}</div>
    <div className="support-view-section"><h3>Marketplace requests</h3>{snapshot.requests.length ? <ul>{snapshot.requests.map((item) => <li key={item.id}>{item.request_code} · {item.destination}, {item.destination_country} · {item.status}</li>)}</ul> : <p>No agency requests found.</p>}</div>
    <div className="support-view-section"><h3>Seller offers</h3>{snapshot.offers.length ? <ul>{snapshot.offers.map((item) => <li key={item.id}>{item.request_code} · {item.destination} · {item.status} · {item.total_minor == null ? '—' : formatMinor(item.total_minor, item.currency)}</li>)}</ul> : <p>No seller offers found.</p>}</div>
    <div className="support-view-section"><h3>Bookings and guest details</h3>{snapshot.bookings.length ? snapshot.bookings.map((booking) => <article className="support-view-record" key={booking.id}>
      <strong>{booking.requestCode} · {booking.destination} · {booking.status}</strong>
      <span>{booking.agencyName} / {booking.sellerName} · {booking.travelStartDate ?? booking.travelMonth ?? 'Dates unavailable'}{booking.travelEndDate ? ` to ${booking.travelEndDate}` : ''}</span>
      {booking.guestDetailsState === 'available' && <pre>{JSON.stringify(booking.guestDetails, null, 2)}</pre>}
      {booking.guestDetailsState !== 'available' && <small>Guest details: {booking.guestDetailsState.replaceAll('_', ' ')}</small>}
    </article>) : <p>No bookings found.</p>}</div>
    <div className="support-view-section"><h3>Private messages</h3>{snapshot.messages.length ? snapshot.messages.map((message) => <article className="support-view-record" key={message.id}>
      <strong>{message.requestCode} · {message.senderOrganizationName} · {message.senderName}</strong>
      <p>{message.body}</p><small>{new Date(message.createdAt).toLocaleString()}</small>
    </article>) : <p>No messages found.</p>}</div>
    <small>Most recent records only · {snapshot.resultCounts.bookings} bookings and {snapshot.resultCounts.privateMessages} messages returned.</small>
  </section>;
}

export function AdminModeration() {
  const { data: reference } = useReferenceData();
  const [reports, setReports] = useState([]);
  const [organizations, setOrganizations] = useState([]);
  const [search, setSearch] = useState('');
  const [notes, setNotes] = useState({});
  const [supportReasons, setSupportReasons] = useState({});
  const [supportTargetId, setSupportTargetId] = useState('');
  const [supportSnapshot, setSupportSnapshot] = useState(null);
  const [supportBusy, setSupportBusy] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function refreshReports() {
    try {
      setReports((await listAdminReports('open')).reports);
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  useEffect(() => { refreshReports(); }, []);
  useEffect(() => {
    let active = true;
    const timeout = window.setTimeout(() => {
      listAdminOrganizations(search.trim())
        .then((result) => active && setOrganizations(result.organizations))
        .catch((requestError) => active && setError(requestError.message));
    }, 250);
    return () => { active = false; window.clearTimeout(timeout); };
  }, [search]);

  async function run(key, action, message) {
    const note = notes[key]?.trim() ?? '';
    if (note.length < 5) {
      setError('Add a note or reason of at least 5 characters first.');
      return;
    }
    setBusy(key);
    setError('');
    setNotice('');
    try {
      await action(note);
      setNotes((current) => ({ ...current, [key]: '' }));
      await refreshReports();
      setOrganizations((await listAdminOrganizations(search.trim())).organizations);
      setNotice(message);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy('');
    }
  }

  async function openSupportView(organization) {
    const reason = supportReasons[organization.id]?.trim() ?? '';
    if (reason.length < 10) {
      setError('Provide a support reason of at least 10 characters before opening the view.');
      return;
    }
    setSupportBusy(organization.id);
    setError('');
    setSupportSnapshot(null);
    try {
      const snapshot = await openAdminSupportView(organization.id, reason);
      setSupportSnapshot(snapshot);
      setSupportReasons((current) => ({ ...current, [organization.id]: '' }));
      setNotice(`Read-only support view opened for ${organization.name}. Access was recorded in the audit log.`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSupportBusy('');
    }
  }

  const noteField = (key, placeholder) => <textarea className="form-input moderation-note" value={notes[key] ?? ''} onChange={(event) => setNotes((current) => ({ ...current, [key]: event.target.value }))} maxLength="500" placeholder={placeholder} />;

  return (
    <>
      <div className="page-heading admin-heading outbox-heading"><div><p className="eyebrow">TRUST AND SAFETY</p><h2>Reports</h2><p className="page-subtitle">Open reports from agencies and sellers. Reporters are notified of the outcome.</p></div><button className="secondary-button" onClick={refreshReports}><RefreshCw size={15} />Refresh</button></div>
      {error && <div className="auth-error" role="alert">{error}</div>}
      {notice && <p className="team-notice" role="status">{notice}</p>}
      <section className="surface-section admin-queue">
        {reports.length ? reports.map((report) => (
          <article className="verification-row" key={report.id}>
            <div className="verification-main">
              <div className="verification-title"><span className="role-option-icon"><Flag size={16} /></span><div><h2>{labelFor(reference?.reportCategories, report.category)}</h2><span>{labelFor(reference?.reportTargetTypes, report.targetType)} from {report.target.name} / reported by {report.reporterName}</span></div>{report.target.suspended && <span className="status-pill expired"><i />Suspended</span>}</div>
              {report.details && <p className="moderation-details">{report.details}</p>}
              <small className="table-secondary">Reported {new Date(report.createdAt).toLocaleString()} / item {report.targetId}</small>
              {noteField(report.id, 'Resolution note (shared as outcome only)')}
            </div>
            <div className="verification-actions">
              <button className="secondary-button" disabled={busy === report.id} onClick={() => run(report.id, (note) => resolveAdminReport(report.id, 'dismissed', note), 'Report dismissed.')}>Dismiss</button>
              <button className="primary-button" disabled={busy === report.id} onClick={() => run(report.id, (note) => resolveAdminReport(report.id, 'actioned', note), 'Report marked as actioned.')}>Mark actioned</button>
            </div>
          </article>
        )) : <div className="empty-state"><ShieldCheck size={24} /><strong>No open reports</strong><span>New reports appear here.</span></div>}
      </section>

      <div className="page-heading admin-heading outbox-heading"><div><p className="eyebrow">ACCOUNT ENFORCEMENT</p><h2>Organizations</h2><p className="page-subtitle">Suspending signs out every member, withdraws active offers and cancels open requests.</p></div></div>
      <section className="surface-section admin-queue">
        <label className="search-field moderation-search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search organizations" aria-label="Search organizations" /></label>
        {organizations.map((organization) => {
          const key = `org-${organization.id}`;
          return (
            <article className="verification-row" key={organization.id}>
              <div className="verification-main">
                <div className="verification-title"><div><h2>{organization.name}</h2><span>{labelFor(reference?.businessTypes, organization.businessType)} / {organization.countryCode} / {organization.memberCount} members{organization.verificationStatus ? ` / ${organization.verificationStatus}` : ''}</span></div>{organization.openReports > 0 && <span className="status-pill draft"><i />{organization.openReports} open reports</span>}{organization.suspendedAt && <span className="status-pill expired"><i />Suspended</span>}</div>
                {organization.suspendedAt && <small className="table-secondary">Suspended {new Date(organization.suspendedAt).toLocaleString()}: {organization.suspensionReason}</small>}
                {noteField(key, organization.suspendedAt ? 'Reason for reinstating' : 'Reason for suspending')}
              </div>
              <div className="verification-actions">
                {organization.suspendedAt
                  ? <button className="primary-button" disabled={busy === key} onClick={() => run(key, (reason) => reinstateOrganization(organization.id, reason), `${organization.name} reinstated.`)}>Reinstate</button>
                  : <button className="secondary-button reject-button" disabled={busy === key} onClick={() => window.confirm(`Suspend ${organization.name}? All members are signed out immediately.`) && run(key, (reason) => suspendOrganization(organization.id, reason), `${organization.name} suspended.`)}><Ban size={14} />Suspend</button>}
                <button className="secondary-button" disabled={supportBusy === organization.id} onClick={() => {
                  setSupportTargetId(supportTargetId === organization.id ? '' : organization.id);
                  setSupportSnapshot(null);
                  setError('');
                }}>Read-only support view</button>
              </div>
              {supportTargetId === organization.id && !supportSnapshot && <div className="support-view-prompt">
                <label className="field-label">Reason for access (required, 10–500 characters)<textarea className="form-input moderation-note" value={supportReasons[organization.id] ?? ''} onChange={(event) => setSupportReasons((current) => ({ ...current, [organization.id]: event.target.value }))} maxLength="500" /></label>
                <button className="primary-button" disabled={supportBusy === organization.id} onClick={() => openSupportView(organization)}>{supportBusy === organization.id ? 'Opening…' : 'Open audited view'}</button>
              </div>}
              {supportSnapshot?.organization.id === organization.id && <SupportViewSnapshot snapshot={supportSnapshot} onClose={() => { setSupportSnapshot(null); setSupportTargetId(''); }} />}
            </article>
          );
        })}
      </section>
    </>
  );
}
