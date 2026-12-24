import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  checkApiHealth,
  getSellerProfile,
  listHotelInventory,
  listMarketplaceOffers,
  listMarketplaceRequests,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from './api.js';

const TOAST_MS = 3200;
const HEALTH_PROBE_MS = 60000;
const INVENTORY_WINDOW_DAYS = 30;

/** Polls the API health endpoint and re-checks when the browser goes online or offline. */
export function useApiHealth() {
  const [apiState, setApiState] = useState('checking');
  useEffect(() => {
    let active = true;
    const probe = () => checkApiHealth().then((healthy) => active && setApiState(healthy ? 'connected' : 'offline'));
    probe();
    const timer = window.setInterval(probe, HEALTH_PROBE_MS);
    window.addEventListener('online', probe);
    window.addEventListener('offline', probe);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('online', probe);
      window.removeEventListener('offline', probe);
    };
  }, []);
  return apiState;
}

/** A short message that clears itself after a few seconds. */
export function useToast() {
  const [toast, setToast] = useState('');
  useEffect(() => {
    if (!toast) return undefined;
    const timeout = window.setTimeout(() => setToast(''), TOAST_MS);
    return () => window.clearTimeout(timeout);
  }, [toast]);
  return [toast, setToast];
}

const NOTIFICATIONS_KEY = ['notifications'];
const NO_ITEMS = [];

/** Keeps the latest value in a ref so effects can call fresh callbacks without re-running. */
function useLatest(value) {
  const ref = useRef(value);
  useEffect(() => { ref.current = value; });
  return ref;
}

/** Notification popover state: loads the list when opened and keeps the unread count in step. */
export function useNotifications(onError) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const onErrorRef = useLatest(onError);

  const query = useQuery({
    queryKey: NOTIFICATIONS_KEY,
    queryFn: async () => {
      const result = await listNotifications();
      // Only a fetched list resets the count; local read/readAll updates adjust it themselves.
      setUnreadCount(result.unreadCount);
      return result;
    },
    enabled: open,
    staleTime: 0,
  });
  const { error, errorUpdatedAt } = query;

  useEffect(() => {
    if (error) onErrorRef.current(error.message);
  }, [error, errorUpdatedAt, onErrorRef]);

  function toggle() {
    setOpen((current) => !current);
  }

  function updateItems(update) {
    queryClient.setQueryData(NOTIFICATIONS_KEY, (current) => current && { ...current, notifications: current.notifications.map(update) });
  }

  async function read(notification) {
    try {
      await markNotificationRead(notification.id);
      updateItems((item) => item.id === notification.id ? { ...item, readAt: new Date().toISOString() } : item);
      setUnreadCount((current) => Math.max(0, current - 1));
    } catch (requestError) {
      onError(requestError.message);
    }
  }

  async function readAll() {
    try {
      await markAllNotificationsRead();
      updateItems((item) => ({ ...item, readAt: item.readAt ?? new Date().toISOString() }));
      setUnreadCount(0);
    } catch (requestError) {
      onError(requestError.message);
    }
  }

  const items = query.data?.notifications ?? NO_ITEMS;
  return { open, setOpen, items, unreadCount, setUnreadCount, loading: query.isFetching, toggle, read, readAll };
}

async function fetchMarketplace(role) {
  const today = new Date().toISOString().slice(0, 10);
  const windowEnd = new Date(Date.now() + INVENTORY_WINDOW_DAYS * 86400000).toISOString().slice(0, 10);
  // Independent reads: load them in parallel rather than one after another.
  const [requestResult, offerResult, profileResult, inventoryResult, notificationResult] = await Promise.all([
    listMarketplaceRequests(),
    ['agency', 'dmc', 'hotelier'].includes(role) ? listMarketplaceOffers() : { offers: [] },
    role === 'dmc' || role === 'hotelier' ? getSellerProfile() : null,
    role === 'hotelier' ? listHotelInventory(today, windowEnd) : { inventory: [] },
    listNotifications(),
  ]);
  return {
    requests: requestResult.requests,
    offers: offerResult.offers,
    sellerProfile: profileResult,
    inventory: inventoryResult.inventory,
    unreadCount: notificationResult.unreadCount,
  };
}

/**
 * Requests, offers, seller profile and hotel inventory for the signed-in role.
 * Cached per role (query key ['marketplace', role]), so a slow response for a previous role
 * can never overwrite the current role's data.
 */
export function useMarketplaceData(role, { onError, onUnreadCount }) {
  const callbacks = useLatest({ onError, onUnreadCount });
  const query = useQuery({
    queryKey: ['marketplace', role],
    queryFn: () => fetchMarketplace(role),
    // Always reload when (re)entering a role, as before.
    staleTime: 0,
  });
  const { data, dataUpdatedAt, error, errorUpdatedAt, isFetching, isPending, refetch } = query;

  useEffect(() => {
    if (isFetching) callbacks.current.onError('');
  }, [isFetching, callbacks]);

  useEffect(() => {
    if (error) callbacks.current.onError(error.message);
  }, [error, errorUpdatedAt, callbacks]);

  useEffect(() => {
    if (data) callbacks.current.onUnreadCount(data.unreadCount);
  }, [data, dataUpdatedAt, callbacks]);

  /** Reloads the current role's data; resolves once the reload settles (it never rejects). */
  const sync = useCallback(() => {
    callbacks.current.onError('');
    return refetch();
  }, [refetch, callbacks]);

  return {
    requests: data?.requests ?? NO_ITEMS,
    offers: data?.offers ?? NO_ITEMS,
    inventory: data?.inventory ?? NO_ITEMS,
    sellerProfile: data?.sellerProfile ?? null,
    loading: isPending || isFetching,
    sync,
  };
}
