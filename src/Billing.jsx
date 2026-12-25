import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, Coins, CreditCard, ExternalLink, FileText, RefreshCw, Sparkles, Star } from 'lucide-react';
import {
  billingInvoiceDocumentUrl, cancelSubscription, changeSubscriptionPlan, confirmStripeCheckout, getBillingOverview, getCreditLedger, listBillingInvoices,
  listBillingPayments, openBillingPortal, resumeSubscription, saveBillingProfile, startBillingCheckout, startSubscription, verifyRazorpayPayment, verifyRazorpaySubscription,
} from './api.js';
import { formatMinor } from './money.js';
import { SkeletonCardGrid } from './Skeleton.jsx';

const RAZORPAY_CHECKOUT_URL = 'https://checkout.razorpay.com/v1/checkout.js';
const statusClass = { active: 'open', trialing: 'open', past_due: 'draft', incomplete: 'draft', canceled: 'cancelled', expired: 'cancelled' };
const statusLabel = { active: 'Active', trialing: 'Starting', past_due: 'Payment due', incomplete: 'Incomplete', canceled: 'Canceled', expired: 'Ended' };
const paymentLabel = { paid: 'Paid', failed: 'Failed', refunded: 'Refunded', partially_refunded: 'Partly refunded', expired: 'Expired', created: 'Started' };

let razorpayLoader = null;
// Razorpay Checkout is loaded only when someone pays on this page.
export function loadRazorpayCheckout() {
  if (typeof window !== 'undefined' && window.Razorpay) return Promise.resolve(window.Razorpay);
  razorpayLoader ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = RAZORPAY_CHECKOUT_URL;
    script.async = true;
    script.onload = () => (window.Razorpay ? resolve(window.Razorpay) : reject(new Error('Razorpay Checkout did not start.')));
    script.onerror = () => {
      razorpayLoader = null;
      script.remove();
      reject(new Error('Razorpay Checkout could not load. Check your connection and try again.'));
    };
    document.head.appendChild(script);
  });
  return razorpayLoader;
}

async function payWithRazorpay(options) {
  const Razorpay = await loadRazorpayCheckout();
  return new Promise((resolve, reject) => {
    const checkout = new Razorpay({
      ...options,
      theme: { color: '#0f6b5c' },
      handler: resolve,
      modal: { ondismiss: () => reject(Object.assign(new Error('Payment was not completed.'), { dismissed: true })) },
    });
    checkout.on('payment.failed', (response) => reject(new Error(response?.error?.description || 'The payment failed. No money was taken.')));
    checkout.open();
  });
}

const formatDate = (value) => (value ? new Date(value).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' }) : '-');

function Price({ price, currency, interval }) {
  if (!price) return null;
  return <span className="billing-price"><strong>{formatMinor(price.total, currency)}</strong>{interval && <small>/{interval}</small>}{price.tax > 0 && <small> incl. {formatMinor(price.tax, currency)} GST</small>}</span>;
}

function BillingProfileForm({ profile, onSaved }) {
  const [form, setForm] = useState({ legalName: profile?.legalName ?? '', gstin: profile?.gstin ?? '', stateCode: profile?.stateCode ?? '', address: profile?.address ?? '', billingEmail: profile?.billingEmail ?? '' });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const update = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      await saveBillingProfile({ ...form, legalName: form.legalName || null, address: form.address || null });
      setMessage('Billing details saved. They appear on your next invoice.');
      onSaved();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="billing-profile-form" onSubmit={submit}>
      <label className="field-label">Legal name<input className="form-input" value={form.legalName} onChange={update('legalName')} maxLength={200} /></label>
      <label className="field-label">GSTIN (optional)<input className="form-input" value={form.gstin} onChange={update('gstin')} maxLength={15} placeholder="27ABCDE1234F1Z5" /></label>
      <label className="field-label">GST state code<input className="form-input" value={form.stateCode} onChange={update('stateCode')} maxLength={2} inputMode="numeric" placeholder="27" disabled={Boolean(form.gstin)} /></label>
      <label className="field-label">Billing email<input className="form-input" type="email" value={form.billingEmail} onChange={update('billingEmail')} maxLength={254} /></label>
      <label className="field-label billing-wide">Address<textarea value={form.address} onChange={update('address')} maxLength={500} rows={2} /></label>
      <div className="billing-form-actions"><button className="primary-button" disabled={saving}>{saving ? 'Saving...' : 'Save details'}</button>{message && <span role="status">{message}</span>}</div>
    </form>
  );
}

export function BillingPanel() {
  const queryClient = useQueryClient();
  const overview = useQuery({ queryKey: ['billing', 'overview'], queryFn: getBillingOverview });
  const payments = useQuery({ queryKey: ['billing', 'payments'], queryFn: listBillingPayments });
  const invoices = useQuery({ queryKey: ['billing', 'invoices'], queryFn: listBillingInvoices });
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const ledger = useQuery({ queryKey: ['billing', 'ledger'], queryFn: getCreditLedger, enabled: ledgerOpen && Boolean(overview.data?.credits) });
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['billing'] });

  // Returning from Stripe Checkout: confirm with the server (the webhook may still be on its way).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const outcome = params.get('billing');
    if (!outcome) return;
    const reference = params.get('reference');
    params.delete('billing');
    params.delete('reference');
    window.history.replaceState(null, '', `${window.location.pathname}${params.size ? `?${params}` : ''}${window.location.hash}`);
    if (outcome === 'canceled') setNotice('Checkout was canceled. No money was taken.');
    if (outcome === 'success' && reference) {
      confirmStripeCheckout(reference)
        .then(() => setNotice('Payment received. Thank you.'))
        .catch(() => setNotice('Payment submitted. It appears here as soon as the provider confirms it.'))
        .finally(() => queryClient.invalidateQueries({ queryKey: ['billing'] }));
    }
  }, [queryClient]);

  async function run(key, action, success) {
    setBusy(key);
    setError('');
    setNotice('');
    try {
      const message = await action();
      if (message !== null) setNotice(message ?? success);
    } catch (requestError) {
      if (!requestError.dismissed) setError(requestError.message);
    } finally {
      setBusy('');
      refresh();
    }
  }

  const buy = (kind, code) => run(`buy:${code}`, async () => {
    const checkout = await startBillingCheckout(kind, code);
    if (checkout.provider === 'stripe') {
      window.location.assign(checkout.url);
      return null;
    }
    const result = await payWithRazorpay({ key: checkout.keyId, amount: checkout.amountMinor, currency: checkout.currency, order_id: checkout.orderId, name: checkout.name, description: checkout.description, prefill: checkout.prefill });
    const verified = await verifyRazorpayPayment(result);
    return verified.status === 'paid' ? 'Payment received. Thank you.' : 'Payment submitted. It appears here as soon as Razorpay confirms it.';
  });

  const subscribe = (planCode) => run(`plan:${planCode}`, async () => {
    const checkout = await startSubscription(planCode);
    if (checkout.provider === 'stripe') {
      window.location.assign(checkout.url);
      return null;
    }
    const result = await payWithRazorpay({ key: checkout.keyId, subscription_id: checkout.razorpaySubscriptionId, name: checkout.name, description: checkout.description, prefill: checkout.prefill });
    await verifyRazorpaySubscription(result);
    return 'Your plan is active.';
  });

  if (overview.isLoading) return <section className="surface-section full-section"><SkeletonCardGrid count={3} label="Loading billing..." /></section>;
  if (overview.error) return <section className="surface-section full-section"><div className="auth-error" role="alert">{overview.error.message}</div></section>;
  const data = overview.data;
  const { currency, subscription } = data;
  const liveSubscription = subscription && ['active', 'trialing', 'past_due'].includes(subscription.status) ? subscription : null;

  return (
    <div className="billing-page">
      {error && <div className="auth-error" role="alert">{error}</div>}
      {notice && <p className="team-notice" role="status">{notice}</p>}
      {!data.checkoutAvailable && <p className="team-notice" role="status">Online payment is not available yet. Contact platform support to buy a plan or credits.</p>}

      {data.enabled.subscriptions && <section className="surface-section full-section">
        <div className="section-heading request-list-heading"><div><p className="eyebrow">PLAN</p><h2>{liveSubscription ? liveSubscription.planName : 'No plan yet'}</h2></div>
          {liveSubscription && <span className={`status-pill ${statusClass[liveSubscription.status]}`}><i />{statusLabel[liveSubscription.status]}</span>}</div>
        {liveSubscription && <div className="billing-current">
          <span>{formatMinor(liveSubscription.amountMinor, liveSubscription.currency)} per {liveSubscription.interval}</span>
          <span>{liveSubscription.cancelAtPeriodEnd ? `Ends ${formatDate(liveSubscription.currentPeriodEnd)}` : `Renews ${formatDate(liveSubscription.currentPeriodEnd)}`}</span>
          {liveSubscription.status === 'past_due' && <span className="billing-warning">The last payment did not go through. Update your payment method to keep the plan.</span>}
          <div className="billing-actions">
            {liveSubscription.cancelAtPeriodEnd
              ? <button className="secondary-button" disabled={Boolean(busy)} onClick={() => run('resume', () => resumeSubscription(), 'Your plan will continue.')}>Keep my plan</button>
              : <button className="secondary-button reject-button" disabled={Boolean(busy)} onClick={() => window.confirm('Cancel at the end of the current period?') && run('cancel', () => cancelSubscription(true), 'Your plan ends at the end of the current period.')}>Cancel plan</button>}
            {liveSubscription.provider === 'stripe' && <button className="secondary-button" disabled={Boolean(busy)} onClick={() => run('portal', async () => { const { url } = await openBillingPortal(); window.location.assign(url); return null; })}><CreditCard size={15} />Payment method</button>}
          </div>
        </div>}
        <div className="billing-grid">
          {data.plans.length ? data.plans.map((plan) => {
            const current = liveSubscription?.planCode === plan.code;
            return <article className={`billing-card ${current ? 'current' : ''}`} key={plan.code}>
              <h3>{plan.name}</h3>
              <Price price={plan.price} currency={currency} interval={plan.interval} />
              {plan.description && <p>{plan.description}</p>}
              <ul>
                {plan.features.monthlyCredits > 0 && <li><Coins size={14} />{plan.features.monthlyCredits} credits each {plan.interval}</li>}
                <li><BadgeCheck size={14} />{plan.features.maxOffersPerMonth ? `${plan.features.maxOffersPerMonth} offers per month` : 'Unlimited offers'}</li>
              </ul>
              {current
                ? <span className="billing-current-label">Current plan</span>
                : <button className="primary-button" disabled={Boolean(busy) || !data.checkoutAvailable}
                  onClick={() => (liveSubscription
                    ? window.confirm(`Switch to ${plan.name}?`) && run(`plan:${plan.code}`, async () => { const result = await changeSubscriptionPlan(plan.code); return result.effective === 'now' ? `Switched to ${plan.name}.` : `You move to ${plan.name} at the start of your next billing period.`; })
                    : subscribe(plan.code))}>
                  {busy === `plan:${plan.code}` ? 'Opening checkout...' : liveSubscription ? 'Switch' : 'Choose plan'}
                </button>}
            </article>;
          }) : <div className="empty-state">No plans are available for your organization yet.</div>}
        </div>
      </section>}

      {data.credits && <section className="surface-section full-section">
        <div className="section-heading request-list-heading"><div><p className="eyebrow">CREDITS</p><h2>{data.credits.balance} credit{data.credits.balance === 1 ? '' : 's'}</h2></div>
          <button className="secondary-button" onClick={() => setLedgerOpen((open) => !open)}>{ledgerOpen ? 'Hide history' : 'Credit history'}</button></div>
        <div className="billing-grid">
          {data.credits.packs.map((pack) => <article className="billing-card" key={pack.code}>
            <h3>{pack.name}</h3><Price price={pack.price} currency={currency} /><p>{pack.credits} credits</p>
            <button className="primary-button" disabled={Boolean(busy) || !data.checkoutAvailable} onClick={() => buy('credit_pack', pack.code)}>{busy === `buy:${pack.code}` ? 'Opening checkout...' : 'Buy'}</button>
          </article>)}
          {!data.credits.packs.length && <div className="empty-state">No credit packs are on sale right now.</div>}
        </div>
        {ledgerOpen && <div className="billing-table-wrap"><table className="billing-table"><thead><tr><th>Date</th><th>Change</th><th>Reason</th><th>Balance</th></tr></thead><tbody>
          {(ledger.data?.entries ?? []).map((entry) => <tr key={entry.id}><td>{formatDate(entry.createdAt)}</td><td className={entry.amount < 0 ? 'billing-negative' : 'billing-positive'}>{entry.amount > 0 ? `+${entry.amount}` : entry.amount}</td><td>{entry.reason.replaceAll('_', ' ')}{entry.note ? ` - ${entry.note}` : ''}</td><td>{entry.balanceAfter}</td></tr>)}
          {ledger.data && !ledger.data.entries.length && <tr><td colSpan={4}>No credit activity yet.</td></tr>}
        </tbody></table></div>}
      </section>}

      {data.featuredListings && <section className="surface-section full-section">
        <div className="section-heading request-list-heading"><div><p className="eyebrow">FEATURED LISTING</p><h2>{data.featuredListings.periods.length ? `Featured until ${formatDate(data.featuredListings.periods.at(-1).endsAt)}` : 'Not featured'}</h2></div><Star size={20} /></div>
        <p className="modal-copy">Featured sellers appear first in the agency supplier directory. A new period starts when the current one ends.</p>
        <div className="billing-grid">
          {data.featuredListings.options.map((option) => <article className="billing-card" key={option.code}>
            <h3>{option.name}</h3><Price price={option.price} currency={currency} /><p>{option.durationDays} days</p>
            <button className="primary-button" disabled={Boolean(busy) || !data.checkoutAvailable} onClick={() => buy('featured_listing', option.code)}><Sparkles size={15} />{busy === `buy:${option.code}` ? 'Opening checkout...' : 'Feature my listing'}</button>
          </article>)}
        </div>
      </section>}

      <section className="surface-section full-section">
        <div className="section-heading request-list-heading"><div><p className="eyebrow">INVOICES</p><h2>Payments and invoices</h2></div><button className="secondary-button" onClick={refresh}><RefreshCw size={15} />Refresh</button></div>
        <div className="billing-table-wrap"><table className="billing-table"><thead><tr><th>Date</th><th>Item</th><th>Amount</th><th>Status</th><th>Invoice</th></tr></thead><tbody>
          {(payments.data?.payments ?? []).map((payment) => <tr key={payment.id}>
            <td>{formatDate(payment.paidAt ?? payment.createdAt)}</td><td>{payment.description}</td><td>{formatMinor(payment.amountMinor, payment.currency)}{payment.refundedMinor > 0 && <small> ({formatMinor(payment.refundedMinor, payment.currency)} refunded)</small>}</td>
            <td><span className={`status-pill ${payment.status === 'paid' ? 'open' : payment.status === 'failed' || payment.status === 'expired' ? 'cancelled' : 'draft'}`}><i />{paymentLabel[payment.status] ?? payment.status}</span></td>
            <td>{payment.invoiceId ? <a href={billingInvoiceDocumentUrl(payment.invoiceId)} target="_blank" rel="noreferrer"><FileText size={14} />View</a> : '-'}</td>
          </tr>)}
          {payments.data && !payments.data.payments.length && <tr><td colSpan={5}>No payments yet.</td></tr>}
        </tbody></table></div>
        {(invoices.data?.invoices ?? []).some((invoice) => invoice.documentType === 'credit_note') && <div className="billing-credit-notes"><strong>Credit notes</strong>
          {invoices.data.invoices.filter((invoice) => invoice.documentType === 'credit_note').map((invoice) => <a key={invoice.id} href={billingInvoiceDocumentUrl(invoice.id)} target="_blank" rel="noreferrer">{invoice.invoiceNumber} - {formatMinor(invoice.totalMinor, invoice.currency)}<ExternalLink size={13} /></a>)}</div>}
      </section>

      <section className="surface-section full-section">
        <div className="section-heading request-list-heading"><div><p className="eyebrow">BILLING DETAILS</p><h2>Invoice details</h2></div></div>
        <p className="modal-copy">Add your GSTIN to claim input tax credit. Prices for Indian customers include 18% GST; payments are processed by {data.provider === 'razorpay' ? 'Razorpay' : 'Stripe'}.</p>
        <BillingProfileForm key={JSON.stringify(data.profile)} profile={data.profile} onSaved={refresh} />
      </section>
    </div>
  );
}
