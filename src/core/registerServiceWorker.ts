const SERVICE_WORKER_URL = '/sw.js';
const UPDATE_CHECK_INTERVAL_MS = 5 * 60 * 1000;

export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) {
    return;
  }

  window.addEventListener(
    'load',
    () => {
      void navigator.serviceWorker
        .register(SERVICE_WORKER_URL, {
          scope: '/',
          updateViaCache: 'none',
        })
        .then((registration) => {
          let lastUpdateCheckAt = Date.now();

          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState !== 'visible') {
              return;
            }
            const now = Date.now();
            if (now - lastUpdateCheckAt < UPDATE_CHECK_INTERVAL_MS) {
              return;
            }
            lastUpdateCheckAt = now;
            void registration.update().catch(() => {});
          });
        })
        .catch(() => {});
    },
    { once: true },
  );
}
