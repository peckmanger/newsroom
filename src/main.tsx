import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { App } from './app';
import { Gate } from './components/Gate';
import { InstallPage } from './components/Install';
import { isUnlocked } from './gate';
import { skipInstallPage, wantsInstallPage } from './install';
import { isAndroid, useInstalled, watchInstall } from './platform';
import { requestPersistence, store } from './storage';
import './styles.css';

// Version 1 kept feed copies in localStorage; they now live in IndexedDB.
Object.keys(localStorage).filter((k) => k.startsWith('nr.cache.')).forEach((k) => localStorage.removeItem(k));

requestPersistence();
watchInstall();
if (isAndroid) document.documentElement.dataset.android = '';
// Dark mode also for the pages before the app itself: install and access code.
document.documentElement.dataset.theme = store.settings().theme;

function Root() {
  // null while the stored key is checked, which takes a moment.
  const [open, setOpen] = useState<boolean | null>(null);
  const installed = useInstalled();
  const [skipped, setSkipped] = useState(false);
  useEffect(() => void isUnlocked().then(setOpen, () => setOpen(false)), []);
  if (open === null) return null;
  if (open) return <App />;
  if (!skipped && wantsInstallPage(installed)) return <InstallPage onSkip={() => { skipInstallPage(); setSkipped(true); }} />;
  return <Gate onUnlock={() => setOpen(true)} />;
}

render(<Root />, document.getElementById('app')!);
