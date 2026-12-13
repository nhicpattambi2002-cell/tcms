import { supabase } from './supabase';
import { queryClient } from './queryClient';

const QUEUE_KEY = 'tcms_offline_sales_queue_v1';

export interface OfflineSaleItem {
  id: string;
  createdAt: number;
  rpcParams: Record<string, unknown>;
}

function readQueue(): OfflineSaleItem[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? (JSON.parse(raw) as OfflineSaleItem[]) : [];
  } catch {
    return [];
  }
}

function writeQueue(items: OfflineSaleItem[]) {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
  updateStatusBanner(items.length);
}

function updateStatusBanner(count: number, customText?: string) {
  if (typeof document === 'undefined') return;
  let el = document.getElementById('tcms-offline-sync-banner');
  if (count === 0 && !customText) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = document.createElement('div');
    el.id = 'tcms-offline-sync-banner';
    el.style.cssText =
      'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:9999;background:#0f172a;color:#fff;padding:10px 16px;border-radius:999px;font-size:12px;font-weight:700;box-shadow:0 8px 24px rgba(0,0,0,0.25);white-space:nowrap;';
    document.body.appendChild(el);
  }
  el.textContent = customText || `⏳ ${count} offline sale(s) saved — will sync when online`;
}

export function queueOfflineSale(rpcParams: Record<string, unknown>) {
  const items = readQueue();
  items.push({
    id: String(rpcParams.p_client_request_id || Date.now()),
    createdAt: Date.now(),
    rpcParams,
  });
  writeQueue(items);
}

let syncing = false;

export async function syncOfflineSales() {
  if (syncing || !navigator.onLine) return;
  const items = readQueue();
  if (items.length === 0) return;

  syncing = true;
  updateStatusBanner(items.length, `🔄 Syncing ${items.length} offline sale(s)...`);

  const remaining: OfflineSaleItem[] = [];
  let syncedCount = 0;

  for (const item of items) {
    try {
      const { error } = await supabase.rpc('record_sale', item.rpcParams);
      if (error) {
        remaining.push(item);
      } else {
        syncedCount++;
      }
    } catch {
      remaining.push(item);
    }
  }

  writeQueue(remaining);
  syncing = false;

  if (syncedCount > 0) {
    queryClient.invalidateQueries();
    if (remaining.length === 0) {
      updateStatusBanner(0, `✅ Synced ${syncedCount} offline sale(s)!`);
      setTimeout(() => updateStatusBanner(0), 3500);
    }
  }
}

export function initOfflineSync() {
  if (typeof window === 'undefined') return;
  window.addEventListener('online', () => {
    void syncOfflineSales();
  });
  const pending = readQueue().length;
  if (pending > 0) {
    if (navigator.onLine) {
      void syncOfflineSales();
    } else {
      updateStatusBanner(pending);
    }
  }
}