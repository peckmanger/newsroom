import { useEffect, useState } from 'preact/hooks';
import { cleanProxy } from './feeds';
import { SOURCES } from './sources';
import type { Article } from './types';
import type { Place } from './weather';

// Everything personal lives in this browser's localStorage. Nothing leaves the device.

export interface Settings {
  /** Sources mixed into the home feed. */
  homeSources: string[];
  /** Sources shown as tabs along the top, in this order. */
  tabSources: string[];
  theme: 'system' | 'light' | 'dark';
  textSize: 'm' | 'l' | 'xl';
  /** Address of the feed proxy (Cloudflare Worker). Optional. */
  proxyUrl: string;
  /** Hide football and other sport. */
  muteSport: boolean;
  /** Further words whose articles are hidden. */
  mutedWords: string[];
  /** Bundesland for Tagesschau regional news (1 to 16), 0 for none. */
  region: number;
  /** Place for the weather; null means the capital of the chosen Bundesland (or Berlin). */
  weatherPlace: Place | null;
}

const defaults = (): Settings => {
  const on = SOURCES.filter((s) => s.defaultOn).map((s) => s.id);
  return {
    homeSources: on,
    tabSources: on,
    theme: 'system',
    textSize: 'm',
    proxyUrl: import.meta.env.VITE_PROXY_URL ?? '',
    muteSport: false,
    mutedWords: [],
    region: 0,
    weatherPlace: null
  };
};

const KEYS = { settings: 'nr.settings', read: 'nr.read', saved: 'nr.saved' } as const;

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

const listeners = new Set<() => void>();
function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full: keep working in memory.
  }
  listeners.forEach((l) => l());
}

export const store = {
  settings: (): Settings => {
    const s = { ...defaults(), ...load<Partial<Settings>>(KEYS.settings, {}) };
    if (!s.proxyUrl) s.proxyUrl = import.meta.env.VITE_PROXY_URL ?? '';
    s.proxyUrl = cleanProxy(s.proxyUrl);
    return s;
  },
  setSettings: (patch: Partial<Settings>) => save(KEYS.settings, { ...store.settings(), ...patch }),
  read: (): string[] => load<string[]>(KEYS.read, []),
  markRead: (id: string) => {
    const r = store.read();
    if (!r.includes(id)) save(KEYS.read, [id, ...r].slice(0, 2000));
  },
  saved: (): Article[] => load<Article[]>(KEYS.saved, []),
  toggleSaved: (a: Article) => {
    const s = store.saved();
    save(KEYS.saved, s.some((x) => x.id === a.id) ? s.filter((x) => x.id !== a.id) : [a, ...s]);
  },
  exportAll: () => JSON.stringify({ app: 'newsroom', version: 1, settings: store.settings(), read: store.read(), saved: store.saved() }, null, 2),
  importAll: (json: string) => {
    const data = JSON.parse(json);
    if (data?.app !== 'newsroom') throw new Error('Keine Newsroom-Datei');
    if (data.settings) save(KEYS.settings, { ...defaults(), ...data.settings });
    if (Array.isArray(data.read)) save(KEYS.read, data.read);
    if (Array.isArray(data.saved)) save(KEYS.saved, data.saved);
  },
  reset: () => {
    Object.values(KEYS).forEach((k) => localStorage.removeItem(k));
    indexedDB.deleteDatabase('keyval-store');
    listeners.forEach((l) => l());
  }
};

/** Re-renders the calling component whenever stored data changes. */
export function useStore<T>(select: () => T): T {
  const [value, setValue] = useState(select);
  useEffect(() => {
    const l = () => setValue(select());
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return value;
}

/** Asks Safari to keep our data instead of clearing it under storage pressure. */
export function requestPersistence() {
  navigator.storage?.persist?.().catch(() => undefined);
}
