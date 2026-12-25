import { useEffect, useState } from 'react';
import { Check, MessageCircle, Save, Send, ShieldCheck } from 'lucide-react';
import { confirmWhatsAppVerification, getWhatsAppSettings, optOutOfWhatsApp, saveWhatsAppAlertTypes, startWhatsAppVerification } from './api.js';
import { SkeletonList } from './Skeleton.jsx';

export function WhatsAppSettings() {
  const [state, setState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [phone, setPhone] = useState('');
  const [consent, setConsent] = useState(false);
  const [code, setCode] = useState('');
  const [changingNumber, setChangingNumber] = useState(false);
  const [selected, setSelected] = useState(new Set());
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [now, setNow] = useState(() => Date.now());

  function apply(result) {
    setState(result);
    setSelected(new Set(result.alertTypes.filter((type) => type.enabled).map((type) => type.value)));
  }

  useEffect(() => {
    getWhatsAppSettings()
      .then(apply)
      .catch((requestError) => setError(requestError.message))
      .finally(() => setLoading(false));
  }, []);

  const canResendAt = state?.contact?.canResendAt ? new Date(state.contact.canResendAt).getTime() : 0;
  useEffect(() => {
    if (canResendAt <= Date.now()) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [canResendAt]);

  async function run(action, task) {
    setBusy(action);
    setError('');
    setNotice('');
    try {
      await task();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy('');
    }
  }

  const updateContact = (contact) => setState((current) => ({ ...current, contact }));

  function sendCode(event) {
    event?.preventDefault();
    return run('send', async () => {
      const result = await startWhatsAppVerification(phone);
      updateContact(result.contact);
      setCode('');
      setChangingNumber(false);
      setNow(Date.now());
      setNotice(`We sent a 6-digit code to ${result.contact.phone} on WhatsApp.`);
    });
  }

  function resendCode() {
    return run('send', async () => {
      if (!phone) {
        setChangingNumber(true);
        throw new Error('Enter your WhatsApp number again to get a new code.');
      }
      const result = await startWhatsAppVerification(phone);
      updateContact(result.contact);
      setNow(Date.now());
      setNotice(`We sent a new code to ${result.contact.phone}.`);
    });
  }

  function verify(event) {
    event.preventDefault();
    return run('verify', async () => {
      const result = await confirmWhatsAppVerification(code);
      updateContact(result.contact);
      setCode('');
      setPhone('');
      setConsent(false);
      setNotice('Your WhatsApp number is verified. Choose which alerts you want below.');
    });
  }

  function optOut() {
    return run('opt-out', async () => {
      const result = await optOutOfWhatsApp();
      updateContact(result.contact);
      setNotice('WhatsApp alerts are turned off. We will not send you any more WhatsApp messages.');
    });
  }

  function saveTypes(event) {
    event.preventDefault();
    return run('save', async () => {
      apply(await saveWhatsAppAlertTypes([...selected]));
      setNotice('WhatsApp alert choices saved.');
    });
  }

  function toggle(value, enabled) {
    setSelected((current) => {
      const next = new Set(current);
      if (enabled) next.add(value);
      else next.delete(value);
      return next;
    });
  }

  if (loading) return <section className="surface-section full-section"><SkeletonList rows={3} avatar={false} side={false} label="Loading WhatsApp settings..." /></section>;
  if (!state) return <section className="surface-section full-section">{error && <p className="auth-error" role="alert">{error}</p>}</section>;

  const contact = state.contact;
  const status = contact?.status ?? 'none';
  const showNumberForm = state.available && (status === 'none' || status === 'opted_out' || changingNumber);
  const resendSeconds = Math.max(0, Math.ceil((canResendAt - now) / 1000));

  return (
    <section className="surface-section full-section notification-settings whatsapp-settings">
      <div className="section-heading request-list-heading"><div><p className="eyebrow">WHATSAPP</p><h2><MessageCircle size={19} />WhatsApp alerts</h2></div></div>
      <p className="privacy-note">Alerts name the type of update and link to VoyageHub. They never include guest names or contact details. You can turn them off here at any time, or reply STOP on WhatsApp.</p>

      {!state.available && status !== 'verified' && <div className="empty-state">WhatsApp alerts are not available yet.</div>}

      {contact && !changingNumber && status !== 'none' && (
        <div className="whatsapp-contact">
          <span><strong>{contact.phone}</strong></span>
          <span className={`status-pill ${status === 'verified' ? 'open' : 'cancelled'}`}><i />{status === 'verified' ? 'Verified' : status === 'pending' ? 'Waiting for code' : 'Turned off'}</span>
          {status === 'opted_out' && contact.optOutSource === 'inbound_stop' && <span className="privacy-note">You replied STOP on WhatsApp.</span>}
        </div>
      )}

      {showNumberForm && (
        <form className="request-form whatsapp-number-form" onSubmit={sendCode}>
          <label className="field-label">WhatsApp number<input className="form-input" type="tel" inputMode="tel" autoComplete="tel" placeholder="+91 98765 43210" value={phone} maxLength={32} onChange={(event) => setPhone(event.target.value)} required /></label>
          <label className="evidence-confirm"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} required />I agree to receive VoyageHub alerts on WhatsApp at this number.</label>
          <div className="modal-actions">
            <button className="primary-button" disabled={busy === 'send' || !consent || !phone.trim()}><Send size={15} />{busy === 'send' ? 'Sending...' : 'Send verification code'}</button>
            {changingNumber && <button type="button" className="secondary-button" onClick={() => setChangingNumber(false)}>Cancel</button>}
          </div>
        </form>
      )}

      {status === 'pending' && !changingNumber && state.available && (
        <form className="request-form whatsapp-code-form" onSubmit={verify}>
          <label className="field-label">Verification code<input className="form-input" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} placeholder="6-digit code" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))} required /></label>
          <div className="modal-actions">
            <button className="primary-button" disabled={busy === 'verify' || code.length !== 6}><ShieldCheck size={15} />{busy === 'verify' ? 'Verifying...' : 'Verify number'}</button>
            <button type="button" className="secondary-button" disabled={busy === 'send' || resendSeconds > 0} onClick={resendCode}>{resendSeconds > 0 ? `Resend in ${resendSeconds}s` : 'Resend code'}</button>
            <button type="button" className="secondary-button" onClick={() => setChangingNumber(true)}>Change number</button>
          </div>
        </form>
      )}

      {status === 'verified' && !changingNumber && (
        <form className="request-form" onSubmit={saveTypes}>
          <fieldset className="whatsapp-alert-types">
            <legend className="field-label">Send these alerts on WhatsApp (email and in-app settings are unchanged)</legend>
            {state.alertTypes.map((type) => (
              <label className="evidence-confirm" key={type.value}><input type="checkbox" checked={selected.has(type.value)} onChange={(event) => toggle(type.value, event.target.checked)} />{type.label}</label>
            ))}
          </fieldset>
          <div className="modal-actions">
            <button className="primary-button" disabled={busy === 'save'}><Save size={15} />{busy === 'save' ? 'Saving...' : 'Save WhatsApp alerts'}</button>
            {state.available && <button type="button" className="secondary-button" onClick={() => { setChangingNumber(true); setConsent(false); }}>Change number</button>}
            <button type="button" className="secondary-button" disabled={busy === 'opt-out'} onClick={optOut}>{busy === 'opt-out' ? 'Turning off...' : 'Turn off WhatsApp alerts'}</button>
          </div>
        </form>
      )}

      {status === 'pending' && !changingNumber && (
        <div className="modal-actions"><button type="button" className="secondary-button" disabled={busy === 'opt-out'} onClick={optOut}>Cancel and turn off WhatsApp alerts</button></div>
      )}

      {error && <p className="auth-error" role="alert">{error}</p>}
      {notice && <p className="privacy-note" role="status"><Check size={15} />{notice}</p>}
    </section>
  );
}
