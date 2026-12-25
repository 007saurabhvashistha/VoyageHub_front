import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { confirmWhatsAppVerification, getWhatsAppSettings, optOutOfWhatsApp, saveWhatsAppAlertTypes, startWhatsAppVerification } from './api.js';
import { WhatsAppSettings } from './WhatsAppSettings.jsx';

vi.mock('./api.js', () => ({
  getWhatsAppSettings: vi.fn(),
  startWhatsAppVerification: vi.fn(),
  confirmWhatsAppVerification: vi.fn(),
  optOutOfWhatsApp: vi.fn(),
  saveWhatsAppAlertTypes: vi.fn(),
}));

const alertTypes = [
  { value: 'offer_submitted', label: 'New offer received', enabled: false },
  { value: 'booking_cancelled', label: 'Booking cancelled', enabled: true },
];

describe('WhatsAppSettings', () => {
  beforeEach(() => vi.resetAllMocks());

  it('collects consent, sends a code and verifies the number', async () => {
    vi.mocked(getWhatsAppSettings).mockResolvedValue({ available: true, provider: 'meta', contact: null, alertTypes });
    vi.mocked(startWhatsAppVerification).mockResolvedValue({ contact: { phone: '+91******3210', status: 'pending', canResendAt: null } });
    vi.mocked(confirmWhatsAppVerification).mockResolvedValue({ contact: { phone: '+91******3210', status: 'verified' } });
    render(<WhatsAppSettings />);

    const send = await screen.findByRole('button', { name: /send verification code/i });
    fireEvent.change(screen.getByLabelText('WhatsApp number'), { target: { value: '98765 43210' } });
    expect(send).toBeDisabled();
    fireEvent.click(screen.getByLabelText(/I agree to receive VoyageHub alerts/));
    fireEvent.click(send);
    await waitFor(() => expect(startWhatsAppVerification).toHaveBeenCalledWith('98765 43210'));

    fireEvent.change(await screen.findByLabelText('Verification code'), { target: { value: '12a3456' } });
    fireEvent.click(screen.getByRole('button', { name: /verify number/i }));
    await waitFor(() => expect(confirmWhatsAppVerification).toHaveBeenCalledWith('123456'));
    expect(await screen.findByText('Verified')).toBeInTheDocument();
  }, 20000);

  it('saves per-type choices and opts out', async () => {
    vi.mocked(getWhatsAppSettings).mockResolvedValue({ available: true, provider: 'meta', contact: { phone: '+91******3210', status: 'verified' }, alertTypes });
    vi.mocked(saveWhatsAppAlertTypes).mockImplementation(async (types) => ({ available: true, provider: 'meta', contact: { phone: '+91******3210', status: 'verified' }, alertTypes: alertTypes.map((type) => ({ ...type, enabled: types.includes(type.value) })) }));
    vi.mocked(optOutOfWhatsApp).mockResolvedValue({ contact: { phone: '+91******3210', status: 'opted_out', optOutSource: 'user' } });
    render(<WhatsAppSettings />);

    fireEvent.click(await screen.findByLabelText('New offer received'));
    fireEvent.click(screen.getByRole('button', { name: /save whatsapp alerts/i }));
    await waitFor(() => expect(saveWhatsAppAlertTypes).toHaveBeenCalledWith(['booking_cancelled', 'offer_submitted']));

    fireEvent.click(screen.getByRole('button', { name: /turn off whatsapp alerts/i }));
    await waitFor(() => expect(optOutOfWhatsApp).toHaveBeenCalled());
    expect(await screen.findByText('Turned off')).toBeInTheDocument();
  }, 20000);

  it('explains when the provider is not configured', async () => {
    vi.mocked(getWhatsAppSettings).mockResolvedValue({ available: false, provider: 'disabled', contact: null, alertTypes });
    render(<WhatsAppSettings />);
    expect(await screen.findByText('WhatsApp alerts are not available yet.')).toBeInTheDocument();
    expect(screen.queryByLabelText('WhatsApp number')).not.toBeInTheDocument();
  });
});
