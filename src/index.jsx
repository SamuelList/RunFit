import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';

const rootEl = document.getElementById('root');
if (rootEl) {
  ReactDOM.createRoot(rootEl).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}

// Register Service Worker in production; cleanly unregister in development
if ('serviceWorker' in navigator) {
  if (import.meta.env.PROD) {
    window.addEventListener('load', () => {
      const hadController = Boolean(navigator.serviceWorker.controller);
      let reloadedForUpdate = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (hadController && !reloadedForUpdate) {
          reloadedForUpdate = true;
          window.location.reload();
        }
      });

      navigator.serviceWorker
        .register('/sw.js', { updateViaCache: 'none' })
        .then((registration) => {
          registration.update().catch(() => {});
          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
              registration.update().catch(() => {});
            }
          });
          setInterval(() => {
            registration.update().catch(() => {});
          }, 60 * 60 * 1000);
        })
        .catch(() => {});
    });
  } else {
    navigator.serviceWorker
      .getRegistrations()
      .then((registrations) => {
        registrations.forEach((registration) => {
          registration.unregister().catch(() => {});
        });
      })
      .catch(() => {});
  }
}

// iOS standalone PWA detection
const isStandalonePWA =
  Boolean(window.navigator.standalone) ||
  Boolean(window.matchMedia?.('(display-mode: standalone)').matches);

if (isStandalonePWA) {
  document.documentElement.classList.add('pwa-mode');
  document.body.classList.add('pwa-mode');

  if (!document.querySelector('meta[name="pwa-mode"]')) {
    const meta = document.createElement('meta');
    meta.name = 'pwa-mode';
    meta.content = 'true';
    document.head.appendChild(meta);
  }
}
