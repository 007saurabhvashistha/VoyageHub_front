import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Coins, FileText, Plus, RefreshCw, RotateCcw, Undo2 } from 'lucide-react';
import {
  adjustOrganizationCredits, billingInvoiceDocumentUrl, createAdminCatalogItem, createAdminPlan, getAdminBillingCatalog, getAdminBillingReadiness,
  listAdminBillingPayments, listBillingWebhookEvents, refundBillingPayment, replayBillingWebhookEvent, updateAdminCatalogItem, updateAdminPlan,
} from './api.js';
import { formatMinor, fromMinorUnits, toMinorUnits } from './money.js';

function SectionHeading({ eyebrow, title, subtitle, action }) {
  return <div className="page-heading admin-heading outbox-heading"><div><p className="eyebrow">{eyebrow}</p><h2>{title}</h2><p className="page-subtitle">{subtitle}</p></div>{action}</div>;
}

// "INR 999, USD 12.50" (major units, before tax) <-> [{ currency, amountMinor }]
export function parsePriceList(text) {
  const prices = [];
  for (const part of text.split(',').map((item) => item.trim()).filter(Boolean)) {
    const match = /^([A-Za-z]{3})\s*=?\s*([0-9]+(?:\.[0-9]{1,3})?)$/.exec(part);
    if (!match) throw new Error(`Write prices like "INR 999, USD 12.50" (got "${part}").`);
    const currency = match[1].toUpperCase();
    prices.push({ currency, amountMinor: toMinorUnits(match[2], currency) });
  }
  if (!prices.length) throw new Error('Add at least one price.');
  return prices;
}

export function formatPriceList(prices) {
  return prices.map((price) => `${price.currency} ${fromMinorUnits(price.amountMinor, price.currency)}`).join(', ');
}

const emptyPlan = { code: '', name: '', interval: 'month', audience: 'seller', monthlyCredits: '0', maxOffersPerMonth: '', prices: '' };
const emptyItem = { kind: 'credit_pack', code: '', name: '', quantity: '', prices: '' };

export function AdminBilling() {
  const queryClient = useQueryClient();
  const readiness = useQuery({ queryKey: ['admin-billing', 'readiness'], queryFn: getAdminBillingReadiness });
  const catalog = useQuery({ queryKey: ['admin-billing', 'catalog'], queryFn: getAdminBillingCatalog });
  const payments = useQuery({ queryKey: ['admin-billing', 'payments'], queryFn: () => listAdminBillingPayments() });
  const [eventFilter, setEventFilter] = useState('');
  const events = useQuery({ queryKey: ['admin-billing', 'events', eventFilter], queryFn: () => listBillingWebhookEvents({ status: eventFilter }) });
  const [planForm, setPlanForm] = useState(emptyPlan);
  const [itemForm, setItemForm] = useState(emptyItem);
  const [credit, setCredit] = useState({ organizationId: '', amount: '', note: '' });
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function run(key, action, success) {
    setBusy(key);
    setError('');
    setNotice('');
    try {
      await action();
      setNotice(success);
      await queryClient.invalidateQueries({ queryKey: ['admin-billing'] });
      return true;
    } catch (requestError) {
      setError(requestError.message);
      return false;
    } finally {
      setBusy('');
    }
  }

  const createPlan = (event) => {
    event.preventDefault();
    run('plan', () => createAdminPlan({
      code: planForm.code, name: planForm.name, interval: planForm.interval, audience: planForm.audience,
      features: { monthlyCredits: Number(planForm.monthlyCredits || 0), maxOffersPerMonth: planForm.maxOffersPerMonth ? Number(planForm.maxOffersPerMonth) : null },
      prices: parsePriceList(planForm.prices),
    }), 'Plan created.').then((ok) => ok && setPlanForm(emptyPlan));
  };

  const createItem = (event) => {
    event.preventDefault();
    run('item', () => createAdminCatalogItem({
      kind: itemForm.kind, code: itemForm.code, name: itemForm.name,
      ...(itemForm.kind === 'credit_pack' ? { credits: Number(itemForm.quantity) } : { durationDays: Number(itemForm.quantity) }),
      prices: Object.fromEntries(parsePriceList(itemForm.prices).map((price) => [price.currency, price.amountMinor])),
    }), 'Item created.').then((ok) => ok && setItemForm(emptyItem));
  };

  const editPlanPrices = (plan) => {
    const next = window.prompt(`Prices for ${plan.name} before tax (changing an amount creates new provider plans; existing subscribers keep their price)`, formatPriceList(plan.prices));
    if (next === null) return;
    run(`plan:${plan.id}`, () => updateAdminPlan(plan.id, { prices: parsePriceList(next) }), 'Plan prices saved.');
  };

  const refund = (payment) => {
    const remaining = payment.amountMinor - payment.refundedMinor;
    const amount = window.prompt(`Refund amount in ${payment.currency} (up to ${fromMinorUnits(remaining, payment.currency)})`, String(fromMinorUnits(remaining, payment.currency)));
    if (amount === null) return;
    const reason = window.prompt('Reason for the refund (recorded in the audit log)');
    if (!reason) return;
    run(`refund:${payment.id}`, () => refundBillingPayment(payment.id, { amountMinor: toMinorUnits(amount, payment.currency), reason, reverseCredits: true }), 'Refund sent to the provider.');
  };

  const submitCredit = (event) => {
    event.preventDefault();
    run('credit', () => adjustOrganizationCredits(credit.organizationId.trim(), { amount: Number(credit.amount), reason: Number(credit.amount) > 0 ? 'admin_grant' : 'admin_adjustment', note: credit.note }), 'Credits updated.')
      .then((ok) => ok && setCredit({ organizationId: '', amount: '', note: '' }));
  };

  const plans = catalog.data?.plans ?? [];
  const items = catalog.data?.catalog ?? [];

  return (
    <>
      <SectionHeading eyebrow="MONETIZATION" title="Billing" subtitle="Plans, credit packs, featured listings, payments, refunds and provider webhooks. Customers see Billing only while a monetization switch is on." action={<button className="secondary-button" onClick={() => queryClient.invalidateQueries({ queryKey: ['admin-billing'] })}><RefreshCw size={15} />Refresh</button>} />
      {error && <div className="auth-error" role="alert">{error}</div>}
      {notice && <p className="team-notice" role="status">{notice}</p>}
      <section className="surface-section admin-queue admin-billing">
        {readiness.data && <div className={`billing-readiness ${readiness.data.ready ? 'ready' : ''}`}>
          <strong>{readiness.data.ready ? 'Billing is configured.' : 'Billing is not ready for live charges.'}</strong>
          <span>INR via {readiness.data.providers.inr}, other currencies via {readiness.data.providers.other}. GST {readiness.data.gstRateBps / 100}%{readiness.data.sellerGstin ? ` / GSTIN ${readiness.data.sellerGstin}` : ' / no seller GSTIN (no GST charged)'}.</span>
          {readiness.data.problems.map((problem) => <small key={problem}>{problem}</small>)}
        </div>}

        <h3>Plans</h3>
        <div className="billing-table-wrap"><table className="billing-table"><thead><tr><th>Plan</th><th>Interval</th><th>For</th><th>Prices (before tax)</th><th>Limits</th><th>Status</th><th /></tr></thead><tbody>
          {plans.map((plan) => <tr key={plan.id}>
            <td><strong>{plan.name}</strong><br /><small>{plan.code}</small></td><td>{plan.interval}</td><td>{plan.audience}</td>
            <td>{plan.prices.map((price) => formatMinor(price.amountMinor, price.currency)).join(', ')}</td>
            <td>{plan.features.monthlyCredits} credits / {plan.features.maxOffersPerMonth ?? 'unlimited'} offers</td>
            <td>{plan.active ? 'Active' : 'Hidden'}</td>
            <td className="billing-row-actions"><button className="secondary-button" disabled={Boolean(busy)} onClick={() => editPlanPrices(plan)}>Prices</button><button className="secondary-button" disabled={Boolean(busy)} onClick={() => run(`plan:${plan.id}`, () => updateAdminPlan(plan.id, { active: !plan.active }), plan.active ? 'Plan hidden.' : 'Plan shown.')}>{plan.active ? 'Hide' : 'Show'}</button></td>
          </tr>)}
          {!plans.length && <tr><td colSpan={7}>No plans yet.</td></tr>}
        </tbody></table></div>
        <form className="admin-billing-form" onSubmit={createPlan}>
          <input className="form-input" aria-label="Plan code" placeholder="code (e.g. seller-pro)" value={planForm.code} onChange={(event) => setPlanForm({ ...planForm, code: event.target.value })} required />
          <input className="form-input" aria-label="Plan name" placeholder="Name" value={planForm.name} onChange={(event) => setPlanForm({ ...planForm, name: event.target.value })} required />
          <select className="form-input" aria-label="Interval" value={planForm.interval} onChange={(event) => setPlanForm({ ...planForm, interval: event.target.value })}><option value="month">Monthly</option><option value="year">Yearly</option></select>
          <select className="form-input" aria-label="Audience" value={planForm.audience} onChange={(event) => setPlanForm({ ...planForm, audience: event.target.value })}>{['seller', 'dmc', 'hotelier', 'agency', 'all'].map((value) => <option key={value} value={value}>{value}</option>)}</select>
          <input className="form-input" aria-label="Credits per period" type="number" min="0" placeholder="Credits per period" value={planForm.monthlyCredits} onChange={(event) => setPlanForm({ ...planForm, monthlyCredits: event.target.value })} />
          <input className="form-input" aria-label="Offers per month" type="number" min="1" placeholder="Offers/month (blank = unlimited)" value={planForm.maxOffersPerMonth} onChange={(event) => setPlanForm({ ...planForm, maxOffersPerMonth: event.target.value })} />
          <input className="form-input" aria-label="Plan prices" placeholder="INR 999, USD 12" value={planForm.prices} onChange={(event) => setPlanForm({ ...planForm, prices: event.target.value })} required />
          <button className="primary-button" disabled={busy === 'plan'}><Plus size={15} />Add plan</button>
        </form>

        <h3>Credit packs and featured listings</h3>
        <div className="billing-table-wrap"><table className="billing-table"><thead><tr><th>Item</th><th>Type</th><th>Gives</th><th>Prices (before tax)</th><th>Status</th><th /></tr></thead><tbody>
          {items.map((item) => <tr key={item.id}>
            <td><strong>{item.name}</strong><br /><small>{item.code}</small></td><td>{item.kind === 'credit_pack' ? 'Credit pack' : 'Featured listing'}</td>
            <td>{item.kind === 'credit_pack' ? `${item.credits} credits` : `${item.durationDays} days`}</td>
            <td>{Object.entries(item.prices).map(([currency, amount]) => formatMinor(amount, currency)).join(', ')}</td><td>{item.active ? 'On sale' : 'Hidden'}</td>
            <td><button className="secondary-button" disabled={Boolean(busy)} onClick={() => run(`item:${item.id}`, () => updateAdminCatalogItem(item.id, { active: !item.active }), item.active ? 'Item hidden.' : 'Item on sale.')}>{item.active ? 'Hide' : 'Show'}</button></td>
          </tr>)}
          {!items.length && <tr><td colSpan={6}>Nothing on sale yet.</td></tr>}
        </tbody></table></div>
        <form className="admin-billing-form" onSubmit={createItem}>
          <select className="form-input" aria-label="Item type" value={itemForm.kind} onChange={(event) => setItemForm({ ...itemForm, kind: event.target.value })}><option value="credit_pack">Credit pack</option><option value="featured_listing">Featured listing</option></select>
          <input className="form-input" aria-label="Item code" placeholder="code (e.g. credits-50)" value={itemForm.code} onChange={(event) => setItemForm({ ...itemForm, code: event.target.value })} required />
          <input className="form-input" aria-label="Item name" placeholder="Name" value={itemForm.name} onChange={(event) => setItemForm({ ...itemForm, name: event.target.value })} required />
          <input className="form-input" aria-label={itemForm.kind === 'credit_pack' ? 'Credits' : 'Days'} type="number" min="1" placeholder={itemForm.kind === 'credit_pack' ? 'Credits' : 'Days'} value={itemForm.quantity} onChange={(event) => setItemForm({ ...itemForm, quantity: event.target.value })} required />
          <input className="form-input" aria-label="Item prices" placeholder="INR 499, USD 6" value={itemForm.prices} onChange={(event) => setItemForm({ ...itemForm, prices: event.target.value })} required />
          <button className="primary-button" disabled={busy === 'item'}><Plus size={15} />Add item</button>
        </form>

        <h3>Credit grant or adjustment</h3>
        <form className="admin-billing-form" onSubmit={submitCredit}>
          <input className="form-input" aria-label="Organization ID" placeholder="Organization ID" value={credit.organizationId} onChange={(event) => setCredit({ ...credit, organizationId: event.target.value })} required />
          <input className="form-input" aria-label="Credit change" type="number" placeholder="+10 or -5" value={credit.amount} onChange={(event) => setCredit({ ...credit, amount: event.target.value })} required />
          <input className="form-input" aria-label="Credit note" placeholder="Reason (audited)" minLength={5} value={credit.note} onChange={(event) => setCredit({ ...credit, note: event.target.value })} required />
          <button className="primary-button" disabled={busy === 'credit'}><Coins size={15} />Apply</button>
        </form>

        <h3>Payments</h3>
        <div className="billing-table-wrap"><table className="billing-table"><thead><tr><th>Date</th><th>Organization</th><th>Item</th><th>Amount</th><th>Status</th><th /></tr></thead><tbody>
          {(payments.data?.payments ?? []).map((payment) => <tr key={payment.id}>
            <td>{new Date(payment.paidAt ?? payment.createdAt).toLocaleDateString()}</td><td>{payment.organizationName}<br /><small>{payment.provider}</small></td><td>{payment.description}</td>
            <td>{formatMinor(payment.amountMinor, payment.currency)}{payment.refundedMinor > 0 && <><br /><small>{formatMinor(payment.refundedMinor, payment.currency)} refunded</small></>}</td><td>{payment.status.replaceAll('_', ' ')}</td>
            <td className="billing-row-actions">
              {payment.invoiceId && <a className="secondary-button" href={billingInvoiceDocumentUrl(payment.invoiceId, true)} target="_blank" rel="noreferrer"><FileText size={14} />Invoice</a>}
              {['paid', 'partially_refunded'].includes(payment.status) && <button className="secondary-button reject-button" disabled={Boolean(busy)} onClick={() => refund(payment)}><Undo2 size={14} />Refund</button>}
            </td>
          </tr>)}
          {payments.data && !payments.data.payments.length && <tr><td colSpan={6}>No payments yet.</td></tr>}
        </tbody></table></div>

        <h3>Provider webhooks</h3>
        <div className="admin-billing-form"><select className="form-input" aria-label="Webhook status" value={eventFilter} onChange={(event) => setEventFilter(event.target.value)}><option value="">All events</option><option value="failed">Failed</option><option value="processed">Processed</option><option value="ignored">Ignored</option></select></div>
        <div className="billing-table-wrap"><table className="billing-table"><thead><tr><th>Received</th><th>Provider</th><th>Event</th><th>Status</th><th /></tr></thead><tbody>
          {(events.data?.events ?? []).map((event) => <tr key={event.id}>
            <td>{new Date(event.receivedAt).toLocaleString()}</td><td>{event.provider}</td><td>{event.eventType}<br /><small>{event.eventId}</small></td>
            <td>{event.status}{event.lastError && <><br /><small>{event.lastError}</small></>}</td>
            <td><button className="secondary-button" disabled={Boolean(busy)} onClick={() => run(`replay:${event.id}`, () => replayBillingWebhookEvent(event.id), 'Event processed again.')}><RotateCcw size={14} />Replay</button></td>
          </tr>)}
          {events.data && !events.data.events.length && <tr><td colSpan={5}>No webhook events yet.</td></tr>}
        </tbody></table></div>
      </section>
    </>
  );
}
