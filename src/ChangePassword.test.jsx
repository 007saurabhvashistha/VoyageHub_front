import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { changePassword } from './api.js';
import { ChangePasswordPanel } from './ChangePassword.jsx';

vi.mock('./api.js', () => ({ changePassword: vi.fn() }));

function fill(current, next, confirm) {
  fireEvent.change(screen.getByLabelText('Current password'), { target: { value: current } });
  fireEvent.change(screen.getByLabelText('New password'), { target: { value: next } });
  fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: confirm } });
  fireEvent.click(screen.getByRole('button', { name: /change password/i }));
}

describe('ChangePasswordPanel', () => {
  beforeEach(() => vi.resetAllMocks());

  it('sends the current and new password and reports revoked sessions', async () => {
    vi.mocked(changePassword).mockResolvedValue({ changed: true, otherSessionsRevoked: 2 });
    render(<ChangePasswordPanel />);
    fill('old-password', 'new-password-123', 'new-password-123');
    await waitFor(() => expect(changePassword).toHaveBeenCalledWith('old-password', 'new-password-123'));
    expect(await screen.findByText('Password changed. 2 other sessions were signed out.')).toBeInTheDocument();
    expect(screen.getByLabelText('Current password')).toHaveValue('');
  });

  it('rejects mismatched passwords without calling the API', async () => {
    render(<ChangePasswordPanel />);
    fill('old-password', 'new-password-123', 'different-password');
    expect(await screen.findByRole('alert')).toHaveTextContent('The new passwords do not match.');
    expect(changePassword).not.toHaveBeenCalled();
  });

  it('shows the server error when the current password is wrong', async () => {
    vi.mocked(changePassword).mockRejectedValue(new Error('The current password is incorrect.'));
    render(<ChangePasswordPanel />);
    fill('wrong-password', 'new-password-123', 'new-password-123');
    expect(await screen.findByRole('alert')).toHaveTextContent('The current password is incorrect.');
  });
});
