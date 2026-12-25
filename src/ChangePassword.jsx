import { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { changePassword } from './api.js';

const passwordBytes = (value) => new TextEncoder().encode(value).length;

export function ChangePasswordPanel() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    if (newPassword.length < 8 || passwordBytes(newPassword) > 72) {
      setError('Password must be at least 8 characters and no more than 72 bytes.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('The new passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      const result = await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setNotice(result.otherSessionsRevoked > 0
        ? `Password changed. ${result.otherSessionsRevoked} other session${result.otherSessionsRevoked === 1 ? ' was' : 's were'} signed out.`
        : 'Password changed.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="surface-section full-section account-panel">
      <div className="section-heading"><div><p className="eyebrow">SIGN-IN</p><h2>Change password</h2></div></div>
      <p className="modal-copy">Changing your password signs out every other device. This session stays signed in.</p>
      <form className="account-delete-form" onSubmit={submit}>
        <label className="field-label">Current password<input className="form-input" type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required /></label>
        <label className="field-label">New password<input className="form-input" type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required /></label>
        <label className="field-label">Confirm new password<input className="form-input" type="password" autoComplete="new-password" minLength={8} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required /></label>
        {error && <p className="auth-error" role="alert">{error}</p>}
        {notice && <p className="auth-success" role="status">{notice}</p>}
        <div className="modal-actions"><button className="primary-button" disabled={saving || !currentPassword || !newPassword || !confirmPassword}><KeyRound size={15} />{saving ? 'Saving...' : 'Change password'}</button></div>
      </form>
    </section>
  );
}
