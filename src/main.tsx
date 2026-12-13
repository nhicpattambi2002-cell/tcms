// Automatic "Install App" floating button for Android/Desktop Chrome
window.addEventListener('beforeinstallprompt', (e: Event) => {
  e.preventDefault();
  const deferredPrompt = e as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
  if (document.getElementById('tcms-install-btn')) return;
  const btn = document.createElement('button');
  btn.id = 'tcms-install-btn';
  btn.textContent = '📲 Install TCMS App';
  btn.style.cssText = 'position:fixed;bottom:18px;right:18px;z-index:9999;background:#065f46;color:#fff;border:none;border-radius:999px;padding:12px 18px;font-weight:700;font-size:13px;box-shadow:0 8px 24px rgba(0,0,0,0.25);cursor:pointer;';
  btn.onclick = async () => {
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') btn.remove();
  };
  document.body.appendChild(btn);
});
window.addEventListener('vite:preloadError', () => { window.location.reload(); });
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './lib/queryClient';
import { AuthProvider } from './context/AuthContext';
import App from './App';
import './index.css';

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