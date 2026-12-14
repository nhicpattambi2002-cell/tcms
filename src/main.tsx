window.addEventListener('vite:preloadError', () => {
  if (!sessionStorage.getItem('tcms_chunk_reloaded')) {
    sessionStorage.setItem('tcms_chunk_reloaded', '1');
    window.location.reload();
  }
});
window.addEventListener('load', () => {
  sessionStorage.removeItem('tcms_chunk_reloaded');
});
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './lib/queryClient';
import { AuthProvider } from './context/AuthContext';
import { initOfflineSync } from './lib/offlineQueue';
import App from './App';
import './index.css';


initOfflineSync();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>
);