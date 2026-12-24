import { useEffect, useState } from 'react';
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
import { useLatestRequest } from './useLatestRequest.js';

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

/** Notification popover state: loads the list when opened and keeps the unread count in step. */
export function useNotifications(onError) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);

  async function toggle() {
    const shouldOpen = !open;
    setOpen(shouldOpen);
    if (!shouldOpen) return;
    setLoading(true);
    try {
      const result = await listNotifications();
      setItems(result.notifications);
      setUnreadCount(result.unreadCount);
    } catch (error) {
      onError(error.message);
    } finally {
      setLoading(false);
    }
  }

  async function read(notification) {
    try {
      await markNotificationRead(notification.id);
      setItems((current) => current.map((item) => item.id === notification.id ? { ...item, readAt: new Date().toISOString() } : item));
      setUnreadCount((current) => Math.max(0, current - 1));
    } catch (error) {
      onError(error.message);
    }
  }

  async function readAll() {
    try {
      await markAllNotificationsRead();
      setItems((current) => current.map((item) => ({ ...item, readAt: item.readAt ?? new Date().toISOString() })));
      setUnreadCount(0);
    } catch (error) {
      onError(error.message);
    }
  }

  return { open, setOpen, items, unreadCount, setUnreadCount, loading, toggle, read, readAll };
}

/**
 * Requests, offers, seller profile and hotel inventory for the signed-in role.
 * Reloads when the role changes; a stale response from a previous role is dropped.
 */
export function useMarketplaceData(role, { onError, onUnreadCount }) {
  const [requests, setRequests] = useState([]);
  const [offers, setOffers] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [sellerProfile, setSellerProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const beginSync = useLatestRequest();

  async function sync() {
    const isCurrent = beginSync();
    setLoading(true);
    onError('');
    try {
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
      if (!isCurrent()) return;
      setRequests(requestResult.requests);
      setOffers(offerResult.offers);
      setSellerProfile(profileResult);
      setInventory(inventoryResult.inventory);
      onUnreadCount(notificationResult.unreadCount);
    } catch (error) {
      if (isCurrent()) onError(error.message);
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }

  useEffect(() => {
    sync();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- reload only when the role changes
  }, [role]);

  return { requests, offers, inventory, sellerProfile, loading, sync };
}
