import { render } from 'preact';
import { App } from './app';
import { requestPersistence } from './storage';
import './styles.css';

// Version 1 kept feed copies in localStorage; they now live in IndexedDB.
Object.keys(localStorage).filter((k) => k.startsWith('nr.cache.')).forEach((k) => localStorage.removeItem(k));

requestPersistence();
render(<App />, document.getElementById('app')!);
