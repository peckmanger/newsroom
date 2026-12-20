import { render } from 'preact';
import { useState } from 'preact/hooks';
import { App } from './app';
import { Gate } from './components/Gate';
import { isUnlocked } from './gate';
import { requestPersistence } from './storage';
import './styles.css';

// Version 1 kept feed copies in localStorage; they now live in IndexedDB.
Object.keys(localStorage).filter((k) => k.startsWith('nr.cache.')).forEach((k) => localStorage.removeItem(k));

requestPersistence();
function Root() {
  const [open, setOpen] = useState(isUnlocked);
  return open ? <App /> : <Gate onUnlock={() => setOpen(true)} />;
}

render(<Root />, document.getElementById('app')!);
