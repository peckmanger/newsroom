import { useState } from 'preact/hooks';
import { unlock } from '../gate';

/** Asks once for the access code; after that the device stays unlocked. */
export function Gate({ onUnlock }: { onUnlock: () => void }) {
  const [code, setCode] = useState('');
  const [state, setState] = useState<'idle' | 'checking' | 'wrong'>('idle');
  const submit = async (e: Event) => {
    e.preventDefault();
    if (!code.trim()) return;
    setState('checking');
    if (await unlock(code)) onUnlock();
    else setState('wrong');
  };
  return (
    <form class="gate" onSubmit={submit}>
      <img class="gate-icon" src={`${import.meta.env.BASE_URL}icon.svg`} alt="" width={84} height={84} />
      <h1 class="gate-title">Newsroom</h1>
      <p class="muted">Bitte gib den Zugangscode ein. Du brauchst ihn nur einmal auf diesem Gerät.</p>
      <input class="text-input" type="password" autocomplete="current-password" autocapitalize="off" placeholder="Zugangscode" aria-label="Zugangscode" value={code} onInput={(e) => { setCode((e.target as HTMLInputElement).value); setState('idle'); }} />
      {state === 'wrong' && <p class="warn small">Der Code stimmt nicht.</p>}
      <button class="read-on gate-btn" type="submit" disabled={state === 'checking'}>{state === 'checking' ? 'Prüfe …' : 'Öffnen'}</button>
    </form>
  );
}
