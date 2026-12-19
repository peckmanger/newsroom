import { useRegisterSW } from 'virtual:pwa-register/preact';

/** Shows "Neue Version verfügbar" after an update is pushed, and reloads on tap. */
export function UpdateBanner() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      // Look for a new version whenever the app comes to the front, and every 30 minutes.
      const check = () => registration.update().catch(() => undefined);
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
      setInterval(check, 30 * 60 * 1000);
    }
  });
  if (!needRefresh) return null;
  return (
    <button class="update-banner" onClick={() => updateServiceWorker(true)}>
      <span>Neue Version verfügbar</span>
      <strong>Neu laden</strong>
    </button>
  );
}
