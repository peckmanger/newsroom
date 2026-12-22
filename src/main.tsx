import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { App } from './app';
import { Gate } from './components/Gate';
import { isUnlocked } from './gate';
import { isAndroid, watchInstall } from './platform';
import { requestPersistence } from './storage';
import './styles.css';

// Version 1 kept feed copies in localStorage; they now live in IndexedDB.
Object.keys(localStorage).filter((k) => k.startsWith('nr.cache.')).forEach((k) => localStorage.removeItem(k));

requestPersistence();
watchInstall();
if (isAndroid) document.documentElement.dataset.android = '';
function Root() {
  // null while the stored key is checked, which takes a moment.
  const [open, setOpen] = useState<boolean | null>(null);
  useEffect(() => void isUnlocked().then(setOpen, () => setOpen(false)), []);
  if (open === null) return null;
  return open ? <App /> : <Gate onUnlock={() => setOpen(true)} />;
}

render(<Root />, document.getElementById('app')!);
