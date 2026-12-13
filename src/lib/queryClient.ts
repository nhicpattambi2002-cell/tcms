import { QueryClient } from '@tanstack/react-query';

const CACHE_KEY = 'tcms_offline_query_cache_v1';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,       // 5 mins: no redundant refetching / zero lag
      gcTime: 1000 * 60 * 60 * 24,    // 24 hours in memory
      refetchOnWindowFocus: false,
      retry: 1,
      networkMode: 'offlineFirst',
    },
    mutations: {
      networkMode: 'offlineFirst',
    },
  },
});

// Restore cached data immediately on startup (0ms load + works offline)
try {
  const raw = localStorage.getItem(CACHE_KEY);
  if (raw) {
    const entries = JSON.parse(raw) as Array<[unknown[], unknown]>;
    for (const [key, data] of entries) {
      queryClient.setQueryData(key, data);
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