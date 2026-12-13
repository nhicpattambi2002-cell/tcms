import { QueryClient } from '@tanstack/react-query';

const CACHE_KEY = 'tcms_offline_query_cache_v2';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 0,
      refetchOnMount: 'always',                   // Always sync latest data from Supabase in background
      gcTime: 1000 * 60 * 60 * 24,    // Keep in memory for 24 hours (instant UI + offline)
      refetchOnWindowFocus: true,     // Auto-update when switching back to computer/phone
      refetchOnReconnect: true,       // Auto-update when internet comes back
      refetchInterval: 15000,         // Live refresh every 15 seconds
      retry: 1,
      networkMode: 'offlineFirst',
    },
    mutations: {
      networkMode: 'offlineFirst',
    },
  },
});

// Show cached data immediately on startup (0ms load + works offline), marked stale so it refreshes in background
try {
  const raw = localStorage.getItem(CACHE_KEY);
  if (raw) {
    const entries = JSON.parse(raw) as Array<[unknown[], unknown]>;
    for (const [key, data] of entries) {
      queryClient.setQueryData(key, data, { updatedAt: 0 });
    }
  }
} catch {
  // ignore storage errors
}

// Save updated data to localStorage in background
let saveTimer: ReturnType<typeof setTimeout> | null = null;
queryClient.getQueryCache().subscribe(() => {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      const queries = queryClient.getQueryCache().getAll();
      const toSave: Array<[unknown[], unknown]> = [];
      for (const q of queries) {
        if (q.state.status === 'success' && q.state.data !== undefined) {
          toSave.push([q.queryKey as unknown[], q.state.data]);
        }
      }
      localStorage.setItem(CACHE_KEY, JSON.stringify(toSave));
    } catch {
      // ignore quota errors
    }
  }, 800);
});