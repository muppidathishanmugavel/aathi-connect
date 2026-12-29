import { offlineDb } from './offlineDb';
import { supabase } from './supabase';
import type { AuthMode, NotificationLog } from '../types/studio';

export function isBrowserNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isBrowserNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (!isBrowserNotificationSupported()) return 'unsupported';
  return Notification.requestPermission();
}

export async function emitStudioNotification(params: {
  category: NotificationLog['category'];
  title: string;
  body: string;
  actionTab?: string;
  relatedOpportunityId?: string;
  mode: AuthMode;
}): Promise<NotificationLog> {
  let deliveredBrowser = false;

  if (isBrowserNotificationSupported() && Notification.permission === 'granted') {
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg && typeof reg.showNotification === 'function') {
          await reg.showNotification(params.title, {
            body: params.body,
            icon: '/pwa-192x192.png',
            badge: '/pwa-192x192.png',
            tag: `aathi-${params.category}`,
          });
          deliveredBrowser = true;
        }
      }
      if (!deliveredBrowser) {
        new Notification(params.title, {
          body: params.body,
          icon: '/pwa-192x192.png',
        });
        deliveredBrowser = true;
      }
    } catch {
      deliveredBrowser = false;
    }
  }

  const record: NotificationLog = {
    id: crypto.randomUUID(),
    category: params.category,
    title: params.title,
    body: params.body,
    actionTab: params.actionTab ?? null,
    relatedOpportunityId: params.relatedOpportunityId ?? null,
    isRead: false,
    deliveredBrowser,
    createdAt: new Date().toISOString(),
  };

  await offlineDb.saveNotificationLog(record);

  if (params.mode === 'supabase' && supabase && navigator.onLine) {
    await supabase.from('notification_logs').insert({
      id: record.id,
      category: record.category,
      title: record.title,
      body: record.body,
      action_tab: record.actionTab,
      related_opportunity_id: record.relatedOpportunityId,
      is_read: false,
      delivered_browser: deliveredBrowser,
    });
  }

  return record;
}
