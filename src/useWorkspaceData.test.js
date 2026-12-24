import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { createQueryWrapper } from './test/queryWrapper.jsx';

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
    const { wrapper } = createQueryWrapper();
    const { result } = renderHook(() => useNotifications(onError), { wrapper });
    expect(api.listNotifications).not.toHaveBeenCalled();
    act(() => result.current.toggle());
    await waitFor(() => expect(result.current.items).toHaveLength(1));
    expect(result.current.unreadCount).toBe(3);
    expect(result.current.loading).toBe(false);
    act(() => result.current.setUnreadCount(0));
    await act(() => result.current.read({ id: 'n1' }));
    expect(result.current.unreadCount).toBe(0);
    expect(result.current.items[0].readAt).not.toBeNull();
    expect(onError).not.toHaveBeenCalled();
  });

  it('marks everything read', async () => {
    const { wrapper } = createQueryWrapper();
    const { result } = renderHook(() => useNotifications(vi.fn()), { wrapper });
    act(() => result.current.toggle());
    await waitFor(() => expect(result.current.unreadCount).toBe(3));
    await act(() => result.current.readAll());
    expect(result.current.unreadCount).toBe(0);
    expect(result.current.items.every((item) => item.readAt)).toBe(true);
  });

  it('reports a list failure through onError', async () => {
    api.listNotifications.mockRejectedValueOnce(new Error('No list'));
    const onError = vi.fn();
    const { wrapper } = createQueryWrapper();
    const { result } = renderHook(() => useNotifications(onError), { wrapper });
    act(() => result.current.toggle());
    await waitFor(() => expect(onError).toHaveBeenCalledWith('No list'));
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
    const { wrapper } = createQueryWrapper();
    const { result, rerender } = renderHook(({ role }) => useMarketplaceData(role, { onError, onUnreadCount }), { initialProps: { role: 'agency' }, wrapper });
    expect(result.current.loading).toBe(true);
    rerender({ role: 'dmc' });
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.requests).toEqual([{ id: 'new-role' }]));
    await act(async () => releaseFirst());
    expect(result.current.requests).toEqual([{ id: 'new-role' }]);
    expect(result.current.sellerProfile).toEqual({ name: 'Seller' });
    expect(result.current.loading).toBe(false);
    expect(onUnreadCount).toHaveBeenCalledWith(3);
  });

  it('reports a load failure through onError', async () => {
    api.listMarketplaceRequests.mockRejectedValueOnce(new Error('Server down'));
    const onError = vi.fn();
    const { wrapper } = createQueryWrapper();
    renderHook(() => useMarketplaceData('agency', { onError, onUnreadCount: vi.fn() }), { wrapper });
    await waitFor(() => expect(onError).toHaveBeenLastCalledWith('Server down'));
  });

  it('sync reloads the current role and clears the previous error', async () => {
    api.listMarketplaceRequests
      .mockRejectedValueOnce(new Error('Server down'))
      .mockResolvedValueOnce({ requests: [{ id: 'r1' }] });
    const onError = vi.fn();
    const { wrapper } = createQueryWrapper();
    const { result } = renderHook(() => useMarketplaceData('agency', { onError, onUnreadCount: vi.fn() }), { wrapper });
    await waitFor(() => expect(onError).toHaveBeenLastCalledWith('Server down'));
    await act(() => result.current.sync());
    await waitFor(() => expect(result.current.requests).toEqual([{ id: 'r1' }]));
    expect(onError).toHaveBeenLastCalledWith('');
    expect(result.current.loading).toBe(false);
  });
});
