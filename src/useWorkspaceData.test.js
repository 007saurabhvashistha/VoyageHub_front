import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

vi.mock('./api.js', () => ({
  checkApiHealth: vi.fn(async () => true),
  getSellerProfile: vi.fn(async () => ({ name: 'Seller' })),
  listHotelInventory: vi.fn(async () => ({ inventory: [] })),
  listMarketplaceOffers: vi.fn(async () => ({ offers: [] })),
  listMarketplaceRequests: vi.fn(),
  listNotifications: vi.fn(async () => ({ notifications: [{ id: 'n1', readAt: null }], unreadCount: 3 })),
  markAllNotificationsRead: vi.fn(async () => ({})),
  markNotificationRead: vi.fn(async () => ({})),
}));

const api = await import('./api.js');
const { useMarketplaceData, useNotifications, useToast } = await import('./useWorkspaceData.js');

afterEach(() => vi.useRealTimers());

describe('useToast', () => {
  it('clears the message after 3.2 seconds', () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useToast());
    act(() => result.current[1]('Saved'));
    expect(result.current[0]).toBe('Saved');
    act(() => vi.advanceTimersByTime(3200));
    expect(result.current[0]).toBe('');
  });
});

describe('useNotifications', () => {
  it('loads on open and never lets the unread count go below zero', async () => {
    const onError = vi.fn();
    const { result } = renderHook(() => useNotifications(onError));
    await act(() => result.current.toggle());
    expect(result.current.items).toHaveLength(1);
    expect(result.current.unreadCount).toBe(3);
    act(() => result.current.setUnreadCount(0));
    await act(() => result.current.read({ id: 'n1' }));
    expect(result.current.unreadCount).toBe(0);
    expect(result.current.items[0].readAt).not.toBeNull();
    expect(onError).not.toHaveBeenCalled();
  });
});

describe('useMarketplaceData', () => {
  it('drops a slow response from the previous role', async () => {
    let releaseFirst;
    api.listMarketplaceRequests
      .mockImplementationOnce(() => new Promise((resolve) => { releaseFirst = () => resolve({ requests: [{ id: 'old-role' }] }); }))
      .mockResolvedValueOnce({ requests: [{ id: 'new-role' }] });
    const onError = vi.fn();
    const onUnreadCount = vi.fn();
    const { result, rerender } = renderHook(({ role }) => useMarketplaceData(role, { onError, onUnreadCount }), { initialProps: { role: 'agency' } });
    rerender({ role: 'dmc' });
    await waitFor(() => expect(result.current.requests).toEqual([{ id: 'new-role' }]));
    await act(async () => releaseFirst());
    expect(result.current.requests).toEqual([{ id: 'new-role' }]);
    expect(result.current.loading).toBe(false);
    expect(onUnreadCount).toHaveBeenCalledWith(3);
  });

  it('reports a load failure through onError', async () => {
    api.listMarketplaceRequests.mockRejectedValueOnce(new Error('Server down'));
    const onError = vi.fn();
    renderHook(() => useMarketplaceData('agency', { onError, onUnreadCount: vi.fn() }));
    await waitFor(() => expect(onError).toHaveBeenLastCalledWith('Server down'));
  });
});
