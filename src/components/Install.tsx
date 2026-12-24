import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { deviceOf } from '../install';
import { installOffers, useInstall } from '../platform';
import { IconShare } from './Icons';

const device = deviceOf(navigator.userAgent, navigator.maxTouchPoints);

const share = <span class="step-icon"><IconShare /></span>;

function steps(): ComponentChildren[] {
  switch (device) {
    case 'iphone':
      return [
        <>Tippe in Safari auf <b>Teilen</b> {share}. Nicht zu sehen? Dann zuerst auf das Menü neben der Adresse.</>,
        <>Tippe auf <b>Zum Home-Bildschirm</b>, eventuell erst nach <b>Mehr anzeigen</b>.</>,
        <>Lass <b>Als Web-App öffnen</b> eingeschaltet und tippe auf <b>Hinzufügen</b>.</>
      ];
    case 'ipad':
      return [
        <>Tippe in Safari auf <b>Teilen</b> {share}.</>,
        <>Tippe auf <b>Zum Home-Bildschirm</b>. Eventuell steht es unter <b>Mehr anzeigen</b>.</>,
        <>Lass <b>Als Web-App öffnen</b> eingeschaltet und tippe auf <b>Hinzufügen</b>.</>
      ];
    case 'android':
      return [
        <>Tippe in Chrome oben rechts auf die <b>drei Punkte</b>.</>,
        <>Tippe auf <b>Zum Startbildschirm hinzufügen</b>.</>,
        <>Tippe auf <b>Installieren</b>.</>
      ];
    case 'mac-safari':
      return [
        <>Klicke in der Menüleiste auf <b>Ablage</b>.</>,
        <>Wähle <b>Zum Dock hinzufügen</b> und bestätige mit <b>Hinzufügen</b>.</>
      ];
    case 'chromium':
      return [
        <>Klicke rechts in der Adressleiste auf das <b>Installieren-Symbol</b>.</>,
        <>Bestätige mit <b>Installieren</b>.</>
      ];
    default:
      return [
        <>Öffne diese Adresse in <b>Chrome</b> oder <b>Edge</b>, auf dem Mac auch in <b>Safari</b>.</>,
        <>Dort erscheint die passende Anleitung.</>
      ];
  }
}

/** The steps for this device, for browsers that cannot open an install dialog themselves. */
export const InstallSteps = () => (
  <ol class="steps">{steps().map((s, i) => <li key={i}><span>{s}</span></li>)}</ol>
);

const isApple = device === 'iphone' || device === 'ipad';

/** First start in a browser: install the app, or see how to, before the access code is asked for. */
export function InstallPage({ onSkip }: { onSkip: () => void }) {
  const install = useInstall();
  const [asked, setAsked] = useState<'no' | 'open' | 'declined' | 'accepted'>('no');
  // Chrome's offer arrives a moment after the start; wait for it instead of flashing the steps.
  const [waiting, setWaiting] = useState(installOffers);
  useEffect(() => {
    const t = setTimeout(() => setWaiting(false), 3000);
    return () => clearTimeout(t);
  }, []);
  const start = () => {
    setAsked('open');
    void install?.().then((ok) => setAsked(ok ? 'accepted' : 'declined'));
  };

  const direct = !!install || asked === 'open' || (waiting && asked === 'no');
  return (
    <main class="gate install">
      <img class="gate-icon" src={`${import.meta.env.BASE_URL}icon.svg`} alt="" width={84} height={84} />
      {asked === 'accepted' ? (
        <>
          <h1 class="gate-title">Fast fertig</h1>
          <p class="muted" role="status">Newsroom wird installiert. Öffne die App dann über ihr neues Symbol und gib dort den Zugangscode ein.</p>
        </>
      ) : (
        <>
          <h1 class="gate-title">Newsroom installieren</h1>
          <p class="muted">Die App bekommt ein eigenes Symbol und öffnet sich ohne Browserleiste.</p>
          {direct ? (
            <button class="read-on gate-btn" onClick={start} disabled={!install}>{install || asked === 'open' ? 'Installieren' : 'Einen Moment …'}</button>
          ) : (
            <>
              <InstallSteps />
              {isApple && <p class="muted small">Öffne Newsroom danach über das neue Symbol und gib dort den Zugangscode ein. Fehlt „Zum Home-Bildschirm“, öffne diese Seite zuerst in Safari.</p>}
            </>
          )}
        </>
      )}
      <button class="gate-skip" onClick={onSkip}>Im Browser weiter</button>
    </main>
  );
}
