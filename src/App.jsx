import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useApiHealth, useMarketplaceData, useNotifications, useToast } from './useWorkspaceData.js';
import {
  BrowserRouter,
  Link,
  Navigate,
  Route,
  Routes,
  useNavigate,
  useParams,
} from 'react-router-dom';
import {
  ArrowUpRight,
  BarChart3,
  BadgeCheck,
  Bell,
  CalendarDays,
  Check,
  ClipboardCheck,
  CreditCard,
  ChevronDown,
  ChevronRight,
  Building2,
  FileText,
  Globe2,
  LayoutDashboard,
  Hotel,
  LogOut,
  MessageSquareText,
  Plus,
  ShieldCheck,
  UsersRound,
  Upload,
  UserCog,
  Webhook,
} from 'lucide-react';

import AuthPage from './AuthPage.jsx';
import ErrorBoundary from './ErrorBoundary.jsx';
import AuthActionPage from './AuthActionPage.jsx';
import AcceptInvitePage from './AcceptInvitePage.jsx';
import { TeamPanel } from './TeamPanel.jsx';
import { OfferFormModal } from './OfferForm.jsx';
import { ReportDialog } from './ReportDialog.jsx';
import { CapabilitiesContext } from './capabilities.js';
import { ThemeToggle } from './ThemeToggle.jsx';
import { PageSkeleton, ShellSkeleton, ComparisonSkeleton } from './LoadingScreens.jsx';

import { useReferenceData } from './referenceData.js';
import { MfaChallengePage, MfaSecurityPanel, MfaSetupPage } from './MfaSecurity.jsx';
import { CookieNotice, LegalAcceptanceGate, LegalLinks } from './Legal.jsx';
import { AccountPanel, DeletionPendingPage } from './AccountPanel.jsx';
import { CreateRequestModal } from './CreateRequestModal.jsx';
import { RequestImportModal } from './RequestImportModal.jsx';
import { OfferComparison, DeadlineExtensionModal, TripChangeModal, MessageThreadModal } from './OfferComparison.jsx';
import { NotificationPopover, pageSubtitle, Overview, RequestWorkspace, OfferWorkspace, SupplierWorkspace } from './MarketplaceViews.jsx';

import {
  acceptOfferNegotiation,
  awardMarketplaceOffer,
  cancelMarketplaceRequest,
  changeRequestTrip,
  createMarketplaceRequest,
  createOfferNegotiation,
  declineOfferNegotiation,
  extendMarketplaceRequestDeadline,
  getCurrentSession,
  listOrganizations,
  listRequestOffers,
  logoutAccount,
  publishMarketplaceRequest,
  reconfirmMarketplaceOffer,
  repostRequest,
  reviseMarketplaceOffer,
  submitDmcOffer,
  submitHotelOffer,
  switchOrganization,
  updateSellerProfile,
  updateSellerSettings,
  saveHotelInventory,
  setMarketplaceOfferShortlisted,
  undoMarketplaceAward,
  uploadOfferAttachment,
  withdrawOfferNegotiation,
} from './api.js';

// Markdown rendering is only needed on these screens, so they load on demand.
const AdminWorkspace = lazy(() => import('./AdminWorkspace.jsx'));
const LegalPage = lazy(() => import('./LegalPage.jsx'));
const AlertPreferencesPanel = lazy(() => import('./SellerSettings.jsx').then((module) => ({ default: module.AlertPreferencesPanel })));
const BookingsWorkspace = lazy(() => import('./Bookings.jsx').then((module) => ({ default: module.BookingsWorkspace })));
const NotificationSettings = lazy(() => import('./NotificationSettings.jsx').then((module) => ({ default: module.NotificationSettings })));
const DisplayCurrencySettings = lazy(() => import('./DisplayCurrencySettings.jsx').then((module) => ({ default: module.DisplayCurrencySettings })));
const IntegrationsPanel = lazy(() => import('./Integrations.jsx').then((module) => ({ default: module.IntegrationsPanel })));
const BillingPanel = lazy(() => import('./Billing.jsx').then((module) => ({ default: module.BillingPanel })));
const ReportsWorkspace = lazy(() => import('./Reports.jsx').then((module) => ({ default: module.ReportsWorkspace })));
const SessionManagementPanel = lazy(() => import('./Sessions.jsx').then((module) => ({ default: module.SessionManagementPanel })));
const ChangePasswordPanel = lazy(() => import('./ChangePassword.jsx').then((module) => ({ default: module.ChangePasswordPanel })));
const VerificationDocuments = lazy(() => import('./SellerDocuments.jsx').then((module) => ({ default: module.VerificationDocuments })));
const DmcOffers = lazy(() => import('./RoleWorkspaces.jsx').then((module) => ({ default: module.DmcOffers })));
const DmcOverview = lazy(() => import('./RoleWorkspaces.jsx').then((module) => ({ default: module.DmcOverview })));
const DmcRequestWorkspace = lazy(() => import('./RoleWorkspaces.jsx').then((module) => ({ default: module.DmcRequestWorkspace })));
const HotelAvailability = lazy(() => import('./RoleWorkspaces.jsx').then((module) => ({ default: module.HotelAvailability })));
const HotelOverview = lazy(() => import('./RoleWorkspaces.jsx').then((module) => ({ default: module.HotelOverview })));
const HotelRequestWorkspace = lazy(() => import('./RoleWorkspaces.jsx').then((module) => ({ default: module.HotelRequestWorkspace })));
const RoleProfile = lazy(() => import('./RoleWorkspaces.jsx').then((module) => ({ default: module.RoleProfile })));
const loadingScreen = <ShellSkeleton label="Loading..." />;

function App() {
  return (
    <BrowserRouter>
      <SessionExpiryListener />
      <ErrorBoundary>
      <Suspense fallback={loadingScreen}>
      <Routes>
        <Route path="/" element={<HomeRedirect />} />
        <Route path="/register" element={<AuthPage mode="register" />} />
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/verify-email" element={<AuthActionPage mode="verify" />} />
        <Route path="/forgot-password" element={<AuthActionPage mode="forgot" />} />
        <Route path="/reset-password" element={<AuthActionPage mode="reset" />} />
        <Route path="/accept-invite" element={<AcceptInvitePage />} />
        <Route path="/mfa-challenge" element={<MfaChallengePage />} />
        <Route path="/mfa-setup" element={<MfaSetupPage />} />
        <Route path="/workspace/:role/*" element={<WorkspaceRoute />} />
        <Route path="/legal/:type" element={<LegalPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      </Suspense>
      </ErrorBoundary>
      <CookieNotice />
    </BrowserRouter>
  );
}

function workspacePathFor(account) {
  if (account.user?.isPlatformAdmin) return '/workspace/admin/verification';
  return `/workspace/${account.organization.businessType}/overview`;
}

/** Sends signed-in users straight to their workspace and everyone else to sign in. */
function HomeRedirect() {
  const [target, setTarget] = useState(null);
  useEffect(() => {
    let active = true;
    getCurrentSession()
      .then((account) => active && setTarget(workspacePathFor(account)))
      .catch(() => active && setTarget('/login'));
    return () => { active = false; };
  }, []);
  return target ? <Navigate to={target} replace /> : loadingScreen;
}

/** api.js raises this when a workspace call answers 401 (session expired or revoked elsewhere). */
function SessionExpiryListener() {
  const navigate = useNavigate();
  useEffect(() => {
    let handled = false;
    const onExpired = () => {
      if (handled) return;
      handled = true;
      navigate('/login', { replace: true, state: { notice: 'Your session has ended. Sign in again to continue.' } });
      window.setTimeout(() => { handled = false; }, 2000);
    };
    window.addEventListener('voyagehub:session-expired', onExpired);
    return () => window.removeEventListener('voyagehub:session-expired', onExpired);
  }, [navigate]);
  return null;
}

function NotFoundPage() {
  return (
    <main className="auth-wait">
      <section>
        <h1>Page not found</h1>
        <p>The page you opened does not exist or has moved.</p>
        <Link to="/">Go to your workspace</Link>
      </section>
    </main>
  );
}

function WorkspaceRoute() {
  const { role } = useParams();
  const [gate, setGate] = useState({ status: 'checking' });
  const allowedRole = ['agency', 'dmc', 'hotelier', 'admin'].includes(role);

  useEffect(() => {
    let active = true;
    setGate({ status: 'checking' });
    getCurrentSession()
      .then((account) => active && setGate({ status: 'authenticated', account }))
      .catch((error) => active && setGate({ status: error.status === 401 ? 'signed_out' : 'unavailable', message: error.message }));
    return () => { active = false; };
  }, [role]);

  if (!allowedRole) return <Navigate to="/" replace />;
  if (gate.status === 'checking') return <ShellSkeleton label="Checking your account..." />;
  if (gate.status === 'signed_out') return <Navigate to="/login" replace />;
  if (gate.status === 'unavailable') {
    return <main className="auth-wait"><section><h1>Account service unavailable</h1><p>{gate.message}</p><Link to="/login">Return to sign in</Link></section></main>;
  }
  if (gate.account.account?.deletionRequestedAt) {
    return <DeletionPendingPage account={gate.account} onCancelled={() => setGate({ status: 'authenticated', account: { ...gate.account, account: { ...gate.account.account, deletionRequestedAt: null, deletionScheduledFor: null, organizationClosureScheduledFor: null } } })} />;
  }
  if (gate.account.pendingLegalDocuments?.length) {
    return <LegalAcceptanceGate documents={gate.account.pendingLegalDocuments} onAccepted={(pending) => setGate({ status: 'authenticated', account: { ...gate.account, pendingLegalDocuments: pending } })} />;
  }
  if (gate.account.user.isPlatformAdmin && role !== 'admin') return <Navigate to="/workspace/admin/verification" replace />;
  if (role === 'admin') {
    if (!gate.account.user.isPlatformAdmin) return <Navigate to="/login" replace />;
    return gate.account.user.mfaEnabled ? <AdminWorkspace account={gate.account} /> : <Navigate to="/mfa-setup" replace />;
  }
  if (gate.account.organization.businessType !== role) return <Navigate to={`/workspace/${gate.account.organization.businessType}/overview`} replace />;

  return <Workspace role={role} account={gate.account} />;
}

const workspaceDetails = {
  agency: { roleLabel: 'Travel agency', title: 'Travel advisor', action: 'New request' },
  dmc: { roleLabel: 'Destination management company', title: 'DMC partner', action: 'Matching requests' },
  hotelier: { roleLabel: 'Hotelier', title: 'Property manager', action: 'Availability' },
};

function OrganizationSwitcher({ account }) {
  const [organizations, setOrganizations] = useState([account.organization]);
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    listOrganizations()
      .then((result) => active && setOrganizations(result.organizations))
      .catch((requestError) => active && setError(requestError.message));
    return () => { active = false; };
  }, [account.organization.id]);

  async function changeOrganization(event) {
    const organizationId = event.target.value;
    if (!organizationId || organizationId === account.organization.id) return;
    setSwitching(true);
    setError('');
    try {
      const result = await switchOrganization(organizationId);
      window.location.assign(`/workspace/${result.organization.businessType}/overview`);
    } catch (requestError) {
      setError(requestError.message);
      setSwitching(false);
    }
  }

  return <>
    <div className="workspace-switcher">
      <span className="workspace-avatar">{account.organization.name[0]?.toUpperCase()}</span>
      <span className="workspace-copy"><strong>{account.organization.name}</strong><small>{workspaceDetails[account.organization.businessType]?.roleLabel}</small></span>
      <ChevronDown size={15} />
      {organizations.length > 1 && <select className="workspace-switcher-select" aria-label="Switch organization" value={account.organization.id} disabled={switching} onChange={changeOrganization}>
        <option value={account.organization.id}>{account.organization.name} / current</option>
        {organizations.filter((organization) => organization.id !== account.organization.id).map((organization) => <option key={organization.id} value={organization.id}>{organization.name} / {workspaceDetails[organization.businessType]?.roleLabel}</option>)}
      </select>}
    </div>
    {error && <p className="workspace-switcher-error" role="alert">{error}</p>}
  </>;
}

const workspaceNavigation = {
  agency: [
    { label: 'Overview', icon: LayoutDashboard },
    { label: 'Requests', icon: FileText },
    { label: 'Offers', icon: MessageSquareText },
    { label: 'Bookings', icon: ClipboardCheck },
    { label: 'Reports', icon: BarChart3 },
    { label: 'Suppliers', icon: UsersRound },
    { label: 'Verification', icon: BadgeCheck },
    { label: 'Team', icon: UserCog },
    { label: 'Integrations', icon: Webhook, capability: 'integration.manage' },
    { label: 'Billing', icon: CreditCard, capability: 'team.manage', billing: true },
    { label: 'Security', icon: ShieldCheck },
    { label: 'Notifications', icon: Bell },
  ],
  dmc: [
    { label: 'Overview', icon: LayoutDashboard },
    { label: 'Matching requests', icon: FileText },
    { label: 'My offers', icon: MessageSquareText },
    { label: 'Bookings', icon: ClipboardCheck },
    { label: 'Performance', icon: BarChart3 },
    { label: 'Company profile', icon: Building2 },
    { label: 'Lead alerts', icon: Bell },
    { label: 'Team', icon: UserCog },
    { label: 'Integrations', icon: Webhook, capability: 'integration.manage' },
    { label: 'Billing', icon: CreditCard, capability: 'team.manage', billing: true },
    { label: 'Security', icon: ShieldCheck },
    { label: 'Notifications', icon: Bell },
  ],
  hotelier: [
    { label: 'Overview', icon: LayoutDashboard },
    { label: 'Booking requests', icon: FileText },
    { label: 'Bookings', icon: ClipboardCheck },
    { label: 'Performance', icon: BarChart3 },
    { label: 'Properties', icon: Hotel },
    { label: 'Lead alerts', icon: Bell },
    { label: 'Availability', icon: CalendarDays },
    { label: 'Team', icon: UserCog },
    { label: 'Integrations', icon: Webhook, capability: 'integration.manage' },
    { label: 'Billing', icon: CreditCard, capability: 'team.manage', billing: true },
    { label: 'Security', icon: ShieldCheck },
    { label: 'Notifications', icon: Bell },
  ],
};

function Workspace({ role, account }) {
  const navigate = useNavigate();
  const details = {
    ...workspaceDetails[role],
    organization: account.organization.name,
    name: account.user.fullName,
    initials: account.user.fullName.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase(),
  };
  const { data: reference } = useReferenceData();
  // Billing appears for owners and managers only while a monetization switch is on.
  const billingOn = Boolean(reference?.monetization && (reference.monetization.subscriptions || reference.monetization.credits || reference.monetization.featuredListings));
  const navigation = workspaceNavigation[role].filter((item) => (!item.capability || account.capabilities?.includes(item.capability)) && (!item.billing || billingOn));
  const canWriteRequests = account.capabilities?.includes('request.write');
  const todayLabel = new Intl.DateTimeFormat('en', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' }).format(new Date()).toUpperCase();
  // Returning from Stripe Checkout or the billing portal opens Billing.
  const [activePage, setActivePage] = useState(() => (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('billing') ? 'Billing' : 'Overview'));
  const [marketplaceError, setMarketplaceError] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [draftToPublish, setDraftToPublish] = useState(null);
  const [responseTarget, setResponseTarget] = useState(null);
  const [comparison, setComparison] = useState(null);
  const [tripChangeTarget, setTripChangeTarget] = useState(null);
  const [deadlineTarget, setDeadlineTarget] = useState(null);
  const [messageThread, setMessageThread] = useState(null);
  const [reportTarget, setReportTarget] = useState(null);
  const [comparisonLoading, setComparisonLoading] = useState(null);
  const navRef = useRef(null);
  const apiState = useApiHealth();
  const [toast, setToast] = useToast();
  const {
    open: notificationsOpen, setOpen: setNotificationsOpen, items: notifications, unreadCount, setUnreadCount,
    loading: notificationsLoading, toggle: toggleNotifications, read: readNotification, readAll: readAllNotifications,
  } = useNotifications(setMarketplaceError);
  const { requests, offers, inventory, sellerProfile, loading: dataLoading, sync: syncMarketplace } = useMarketplaceData(role, {
    onError: setMarketplaceError,
    onUnreadCount: setUnreadCount,
  });

  async function signOut() {
    try {
      await logoutAccount();
      navigate('/login', { replace: true });
    } catch (error) {
      setToast(error.message);
    }
  }

  const filteredRequests = requests.filter((request) => {
    const matchesQuery = `${request.requestCode} ${request.destination} ${request.country}`.toLowerCase().includes(query.toLowerCase());
    const matchesStatus = statusFilter === 'all' || request.status === statusFilter || request.lifecycleStatus === statusFilter;
    return matchesQuery && matchesStatus;
  });

  async function saveRequestDraft(fields) {
    try {
      const result = await createMarketplaceRequest(fields);
      setDraftToPublish(result.request);
      setActivePage('Requests');
      await syncMarketplace();
    } catch (error) {
      setMarketplaceError(error.message);
    }
  }

  async function cloneRequest(source) {
    try {
      const result = await repostRequest(source.id);
      setDraftToPublish(result.request);
      setCreateOpen(true);
      await syncMarketplace();
      setToast(`Draft copied from ${source.requestCode}. Review it before publishing.`);
    } catch (error) {
      setMarketplaceError(error.message);
    }
  }

  async function publishDraft() {
    if (!draftToPublish) return;
    try {
      const result = await publishMarketplaceRequest(draftToPublish.id);
      setDraftToPublish(null);
      setCreateOpen(false);
      await syncMarketplace();
      setToast(`Published to ${result.targetedSellerCount} verified sellers.`);
    } catch (error) {
      setMarketplaceError(error.message);
    }
  }

  async function saveSellerOffer(payload, files = []) {
    if (!responseTarget) return null;
    const tripPayload = { ...payload, trip_version: responseTarget.tripVersion };
    let saved;
    try {
      saved = responseTarget.reviseOfferId
        ? await reviseMarketplaceOffer(responseTarget.reviseOfferId, tripPayload)
        : await (role === 'dmc' ? submitDmcOffer : submitHotelOffer)(responseTarget.id, tripPayload);
    } catch (error) {
      return error.message;
    }
    const failedFiles = [];
    for (const file of files) {
      try {
        await uploadOfferAttachment(saved.offer.id, file);
      } catch (error) {
        failedFiles.push(`${file.name}: ${error.message}`);
      }
    }
    setResponseTarget(null);
    await syncMarketplace();
    if (failedFiles.length) setMarketplaceError(`The offer was saved, but some files were not attached. ${failedFiles.join(' ')}`);
    setToast(responseTarget.reviseOfferId ? 'Revised offer sent to the agency.' : role === 'hotelier' ? 'Room quote submitted to the requesting agency.' : 'Offer submitted to the requesting agency.');
    return null;
  }

  async function reconfirmOffer(request) {
    try {
      await reconfirmMarketplaceOffer(request.myOfferId, request.tripVersion);
      await syncMarketplace();
      setToast('Offer re-confirmed for the updated trip.');
    } catch (error) {
      setMarketplaceError(error.message);
    }
  }

  async function saveTripChange(trip) {
    try {
      const result = await changeRequestTrip(tripChangeTarget.id, { ...trip, trip_version: tripChangeTarget.tripVersion });
      setTripChangeTarget(null);
      await syncMarketplace();
      if (comparison?.request.id === result.request.id) {
        const refreshed = await listRequestOffers(result.request.id);
        setComparison({ request: { ...comparison.request, ...result.request }, offers: refreshed.offers });
      }
      setToast(result.offersAwaitingReconfirmation
        ? `Trip updated. ${result.offersAwaitingReconfirmation} seller offer(s) must be re-confirmed before you can award them.`
        : 'Trip updated and matched sellers notified.');
      return null;
    } catch (error) {
      return error.message;
    }
  }

  async function saveDeadlineExtension(change) {
    if (!deadlineTarget) return 'Request not found.';
    try {
      await extendMarketplaceRequestDeadline(deadlineTarget.id, change);
      setDeadlineTarget(null);
      await syncMarketplace();
      setToast('Response deadline extended. Matched sellers were notified.');
      return null;
    } catch (error) {
      return error.message;
    }
  }

  async function cancelRequest(request) {
    if (!window.confirm(`Cancel ${request.requestCode}? Sellers will be notified and active offers withdrawn.`)) return;
    try {
      await cancelMarketplaceRequest(request.id);
      if (comparison?.request.id === request.id) setComparison(null);
      await syncMarketplace();
      setToast(`${request.requestCode} cancelled.`);
    } catch (error) {
      setMarketplaceError(error.message);
    }
  }

  async function refreshComparison(requestId) {
    const refreshed = await listRequestOffers(requestId);
    setComparison((current) => current?.request.id === requestId ? { ...current, offers: refreshed.offers } : current);
  }

  async function sendNegotiation(offer, payload) {
    try {
      await createOfferNegotiation(offer.id, payload);
      await refreshComparison(offer.requestId);
      setToast(payload.kind === 'counter_offer' ? `Counter-offer sent to ${offer.sellerName}.` : `Revision request sent to ${offer.sellerName}.`);
      return null;
    } catch (error) {
      return error.message;
    }
  }

  async function setOfferShortlisted(offer, shortlisted) {
    try {
      await setMarketplaceOfferShortlisted(offer.id, shortlisted);
      await refreshComparison(offer.requestId);
      setToast(shortlisted ? `${offer.sellerName} added to shortlist.` : `${offer.sellerName} removed from shortlist.`);
    } catch (error) {
      setMarketplaceError(error.message);
    }
  }

  async function withdrawNegotiation(offer) {
    try {
      await withdrawOfferNegotiation(offer.openNegotiation.id);
      await refreshComparison(offer.requestId);
      setToast('Request withdrawn. The seller can no longer answer it.');
    } catch (error) {
      setMarketplaceError(error.message);
    }
  }

  async function answerNegotiation(negotiation, accept, note) {
    try {
      if (accept) await acceptOfferNegotiation(negotiation.id);
      else await declineOfferNegotiation(negotiation.id, note);
      await syncMarketplace();
      setToast(accept ? 'Counter price accepted. The agency has been notified.' : 'Decline sent to the agency.');
      return null;
    } catch (error) {
      return error.message;
    }
  }

  async function saveInventory(rows) {
    try {
      const result = await saveHotelInventory(rows);
      await syncMarketplace();
      setToast(`Saved ${result.savedCount} room inventory rows.`);
    } catch (error) {
      setMarketplaceError(error.message);
    }
  }

  async function saveSellerProfile(profile) {
    try {
      const result = await updateSellerProfile(profile);
      await syncMarketplace();
      setToast(result.changed ? 'Profile updated. A new verification review is required before bidding.' : 'No profile changes to save.');
      return true;
    } catch (error) {
      setMarketplaceError(error.message);
      return false;
    }
  }

  async function saveSellerSettings(settings) {
    try {
      const result = await updateSellerSettings(settings);
      await syncMarketplace();
      setToast(result.acceptingRequests ? 'Matching preferences saved. Your organization can receive new requests.' : 'Matching preferences saved. New requests are paused.');
      return true;
    } catch (error) {
      setMarketplaceError(error.message);
      return false;
    }
  }

  async function openComparison(request) {
    if (!request) {
      setToast('No agency request is attached to this offer.');
      return;
    }
    if (request.status === 'draft') {
      setDraftToPublish(request);
      setCreateOpen(true);
      return;
    }
    setComparisonLoading(request);
    try {
      const result = await listRequestOffers(request.id);
      setComparison({ request, offers: result.offers });
    } catch (error) {
      setMarketplaceError(error.message);
    } finally {
      setComparisonLoading(null);
    }
  }

  // Slides the sidebar highlight to the active item (vertical rail, or the bottom bar on phones).
  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return undefined;
    const place = () => {
      const active = nav.querySelector('.nav-item.active');
      const indicator = nav.querySelector('.nav-indicator');
      if (!indicator) return;
      if (!active) { indicator.classList.remove('ready'); return; }
      indicator.style.setProperty('--nav-x', `${active.offsetLeft}px`);
      indicator.style.setProperty('--nav-y', `${active.offsetTop}px`);
      indicator.style.setProperty('--nav-w', `${active.offsetWidth}px`);
      indicator.style.setProperty('--nav-h', `${active.offsetHeight}px`);
      indicator.classList.add('ready');
    };
    place();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    observer?.observe(nav);
    return () => observer?.disconnect();
  }, [activePage, navigation.length]);

  return (
    <CapabilitiesContext.Provider value={account.capabilities ?? []}>
    <div className="app-shell">
      <aside className="sidebar" aria-label="Main navigation">
        <a className="brand" href="#overview" onClick={() => setActivePage('Overview')} aria-label="Lead Exchange home">
          <span className="brand-mark"><Globe2 size={20} strokeWidth={1.8} /></span>
          <span className="brand-copy"><strong>LEAD EXCHANGE</strong><small>by VoyageHub</small></span>
        </a>

        <OrganizationSwitcher account={account} />

        <p className="nav-caption">WORKSPACE</p>
        <nav className="primary-nav" ref={navRef}>
          <span className="nav-indicator" aria-hidden="true" />
          {navigation.map(({ label, icon: Icon }) => (
            <button key={label} className={`nav-item ${activePage === label ? 'active' : ''}`} onClick={() => setActivePage(label)} title={label} aria-label={label}>
              <Icon size={18} strokeWidth={1.8} />
              <span>{label}</span>
              {label === 'Offers' && <span className="nav-count">{offers.length}</span>}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="region-note"><Globe2 size={15} /><span>Global workspace</span><span className="region-code">Defaults {reference ? `${reference.defaults.country} / ${reference.defaults.currency}` : '...'}</span></div>
          <div className="profile-row">
            <span className="profile-avatar">{details.initials}</span>
            <span className="profile-copy"><strong>{details.name}</strong><small>{details.title}</small></span>
            <button className="icon-button profile-menu" aria-label="Sign out" onClick={signOut}><LogOut size={16} /></button>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb"><span>{details.organization}</span><ChevronRight size={14} /><strong>{activePage}</strong></div>
          <div className="topbar-actions">
            <span className={`api-indicator ${apiState}`}><i />{apiState === 'connected' ? 'API connected' : apiState === 'offline' ? 'API offline' : 'Checking API'}</span>
            <span className="preview-label"><span />Connected workspace</span>
            <ThemeToggle />
            <button className="icon-button notification-button" aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`} aria-expanded={notificationsOpen} onClick={toggleNotifications}><Bell size={18} />{unreadCount > 0 && <span className="notification-count">{unreadCount > 9 ? '9+' : unreadCount}</span>}</button>
          </div>
        </header>

        <div className="page-wrap">
          <div className="page-view" key={activePage}>
          <div className="page-heading">
            <div>
              <p className="eyebrow">{todayLabel}</p>
              <h1>{activePage === 'Overview' ? `Good morning, ${details.name.split(' ')[0]}` : activePage}</h1>
              <p className="page-subtitle">{activePage === 'Overview' ? overviewSubtitle(role) : pageSubtitle(activePage, role)}</p>
            </div>
            {!['Security', 'Team', 'Integrations', 'Billing'].includes(activePage) && (role !== 'agency' || canWriteRequests) && <div className="page-heading-actions">
              {role === 'agency' && <button className="secondary-button" onClick={() => setImportOpen(true)}><Upload size={15} />Import from CRM</button>}
              <button className="primary-button" onClick={() => role === 'agency' ? setCreateOpen(true) : setActivePage(details.action)}>
                {role === 'agency' ? <Plus size={17} /> : <ArrowUpRight size={16} />}{details.action}
              </button>
            </div>}
          </div>

          {marketplaceError && <div className="auth-error marketplace-error" role="alert">{marketplaceError}</div>}
          <Suspense fallback={<PageSkeleton />}>
          {role === 'agency' && activePage === 'Overview' && <Overview requests={requests} offers={offers} loading={dataLoading} onOpenRequests={() => setActivePage('Requests')} onOpenOffers={() => setActivePage('Offers')} onOpenRequest={openComparison} />}
          {role === 'agency' && activePage === 'Requests' && (
            <RequestWorkspace
              requests={filteredRequests}
              loading={dataLoading}
              query={query}
              setQuery={setQuery}
              statusFilter={statusFilter}
              setStatusFilter={setStatusFilter}
              onCreate={() => setCreateOpen(true)}
              onCloneRequest={canWriteRequests ? cloneRequest : null}
              onExtendDeadline={canWriteRequests ? setDeadlineTarget : null}
              onCancelRequest={canWriteRequests ? cancelRequest : null}
              onOpenRequest={openComparison}
            />
          )}
          {role === 'agency' && activePage === 'Offers' && <OfferWorkspace offers={offers} onCompare={(offer) => openComparison(requests.find((item) => item.id === offer.requestId))} />}
          {role === 'agency' && activePage === 'Reports' && <ReportsWorkspace role={role} />}
          {role === 'agency' && activePage === 'Suppliers' && <SupplierWorkspace />}
          {role === 'agency' && activePage === 'Verification' && <section className="surface-section full-section"><div className="section-heading request-list-heading"><div><p className="eyebrow">AGENCY VERIFICATION</p><h2>{details.organization}</h2></div></div><p className="modal-copy">Verified agencies show a badge on every request, so sellers know the buyer is a real business.</p><VerificationDocuments submittable /></section>}
          {activePage === 'Security' && <MfaSecurityPanel account={account} />}
          {activePage === 'Security' && <ChangePasswordPanel />}
          {activePage === 'Security' && <SessionManagementPanel />}
          {activePage === 'Security' && <AccountPanel account={account} onDeleted={(result) => navigate('/login', { replace: true, state: { notice: `Account deletion scheduled for ${new Date(result.scheduledFor).toLocaleDateString()}. Sign in before then to cancel.` } })} />}
          {activePage === 'Team' && <TeamPanel account={account} />}
          {activePage === 'Integrations' && <IntegrationsPanel />}
          {activePage === 'Billing' && billingOn && <BillingPanel />}
          {activePage === 'Bookings' && <BookingsWorkspace />}
          {activePage === 'Notifications' && <NotificationSettings />}
          {activePage === 'Notifications' && <DisplayCurrencySettings />}
          {role === 'dmc' && activePage === 'Overview' && <DmcOverview requests={requests} offers={offers} sellerProfile={sellerProfile} loading={dataLoading} onOpenRequests={() => setActivePage('Matching requests')} onOpenOffers={() => setActivePage('My offers')} onRespond={setResponseTarget} />}
          {role === 'dmc' && activePage === 'Matching requests' && <DmcRequestWorkspace requests={requests} sellerProfile={sellerProfile} loading={dataLoading} onRespond={setResponseTarget} onReconfirm={reconfirmOffer} onAnswerNegotiation={answerNegotiation} onRevise={(request) => setResponseTarget({ ...request, reviseOfferId: request.myOfferId })} onReport={(request) => setReportTarget({ type: 'request', id: request.id, label: `request ${request.requestCode}` })} onMessage={(request) => setMessageThread({ requestId: request.id, requestCode: request.requestCode, peerName: request.agencyName })} />}
          {role === 'dmc' && activePage === 'My offers' && <DmcOffers offers={offers} loading={dataLoading} />}
          {role === 'dmc' && activePage === 'Performance' && <ReportsWorkspace role={role} />}
          {role === 'dmc' && activePage === 'Company profile' && <RoleProfile role="dmc" profile={sellerProfile} organization={details.organization} onSave={saveSellerProfile} onSaveSettings={saveSellerSettings} onDocumentsChanged={syncMarketplace} />}
          {role === 'hotelier' && activePage === 'Overview' && <HotelOverview requests={requests} offers={offers} sellerProfile={sellerProfile} loading={dataLoading} onOpenRequests={() => setActivePage('Booking requests')} onOpenAvailability={() => setActivePage('Availability')} onRespond={setResponseTarget} />}
          {role === 'hotelier' && activePage === 'Booking requests' && <HotelRequestWorkspace requests={requests} sellerProfile={sellerProfile} loading={dataLoading} onRespond={setResponseTarget} onReconfirm={reconfirmOffer} onAnswerNegotiation={answerNegotiation} onRevise={(request) => setResponseTarget({ ...request, reviseOfferId: request.myOfferId })} onReport={(request) => setReportTarget({ type: 'request', id: request.id, label: `request ${request.requestCode}` })} onMessage={(request) => setMessageThread({ requestId: request.id, requestCode: request.requestCode, peerName: request.agencyName })} />}
          {role === 'hotelier' && activePage === 'Properties' && <RoleProfile role="hotelier" profile={sellerProfile} organization={details.organization} onSave={saveSellerProfile} onSaveSettings={saveSellerSettings} onDocumentsChanged={syncMarketplace} />}
          {role === 'hotelier' && activePage === 'Performance' && <ReportsWorkspace role={role} />}
          {role !== 'agency' && activePage === 'Lead alerts' && <AlertPreferencesPanel role={role} />}
          {role === 'hotelier' && activePage === 'Availability' && <HotelAvailability inventory={inventory} loading={dataLoading} onSave={saveInventory} />}
          </Suspense>
          </div>

          <footer className="page-footer"><span>Lead Exchange</span><LegalLinks /></footer>
        </div>
      </main>

      {importOpen && <RequestImportModal onClose={() => setImportOpen(false)} onImported={(result) => {
        setImportOpen(false);
        setActivePage('Requests');
        setToast(`${result.created.length} draft request${result.created.length === 1 ? '' : 's'} imported${result.totals.duplicates ? `; ${result.totals.duplicates} already imported and skipped` : ''}. Review and publish them from Requests.`);
      }} />}
      {createOpen && <CreateRequestModal draft={draftToPublish} onClose={() => { setCreateOpen(false); setDraftToPublish(null); }} onCreate={saveRequestDraft} onPublish={publishDraft} />}

      {responseTarget && <OfferFormModal role={role} target={responseTarget} roomTypes={[...new Set(inventory.map((item) => item.roomType))]} onClose={() => setResponseTarget(null)} onSubmit={saveSellerOffer} />}
      {comparison && <OfferComparison request={comparison.request} offers={comparison.offers} onShortlist={setOfferShortlisted} onNegotiate={sendNegotiation} onWithdrawNegotiation={withdrawNegotiation} onChangeTrip={() => setTripChangeTarget(comparison.request)} onRepost={async () => {
        try {
          const other = reference?.requirementTypes.find((type) => type.value !== comparison.request.requirementType)?.value;
          const result = await repostRequest(comparison.request.id, { requirementType: other, cancelOriginal: true });
          setComparison(null);
          await syncMarketplace();
          setToast(`Lead cancelled and copied to draft ${result.request.requestCode}. Review and publish it.`);
        } catch (error) {
          setMarketplaceError(error.message);
        }
      }} onReport={(offer) => setReportTarget({ type: 'offer', id: offer.id, label: `offer from ${offer.sellerName}` })} onMessage={(offer) => setMessageThread({ requestId: comparison.request.id, requestCode: comparison.request.requestCode, sellerOrganizationId: offer.sellerOrganizationId, peerName: offer.sellerName })} onAward={async (selections, notSelectedReason) => {
        try {
          await awardMarketplaceOffer(comparison.request.id, selections, notSelectedReason);
          setComparison(null);
          await syncMarketplace();
          setToast(`${selections.length > 1 ? `Awarded to ${selections.length} sellers.` : 'Offer awarded.'} You can undo it for ${reference?.limits.awardUndoWindowMinutes} minutes from the request. Confirm the booking under Bookings to share guest details.`);
        } catch (error) {
          setMarketplaceError(error.message);
        }
      }} onUndoAward={async (reason) => {
        try {
          const result = await undoMarketplaceAward(comparison.request.id, reason);
          setComparison(null);
          await syncMarketplace();
          setToast(`Award undone. ${result.restoredOffers} offer(s) are active again and the request is ${result.status}.`);
        } catch (error) {
          setMarketplaceError(error.message);
        }
      }} onClose={() => setComparison(null)} />}
      {comparisonLoading && !comparison && <ComparisonSkeleton />}
      {tripChangeTarget && <TripChangeModal request={tripChangeTarget} onClose={() => setTripChangeTarget(null)} onSave={saveTripChange} />}
      {deadlineTarget && <DeadlineExtensionModal request={deadlineTarget} onClose={() => setDeadlineTarget(null)} onSave={saveDeadlineExtension} />}
      {messageThread && <MessageThreadModal {...messageThread} onReport={(message) => setReportTarget({ type: 'message', id: message.id, label: `message from ${message.senderName}` })} onClose={() => setMessageThread(null)} />}
      {reportTarget && <ReportDialog target={reportTarget} onClose={() => setReportTarget(null)} onReported={() => setToast('Report sent to platform operations.')} />}
      {notificationsOpen && <NotificationPopover notifications={notifications} unreadCount={unreadCount} loading={notificationsLoading} onClose={() => setNotificationsOpen(false)} onRead={readNotification} onReadAll={readAllNotifications} />}

      {toast && <div className="toast" role="status"><Check size={16} />{toast}</div>}
    </div>
    </CapabilitiesContext.Provider>
  );
}

function overviewSubtitle(role) {
  if (role === 'dmc') return 'Destination opportunities selected for your team.';
  if (role === 'hotelier') return 'Your property requests and room inventory.';
  return 'Your marketplace at a glance.';
}

export default App;
