import { useSwipeBack } from '../swipe';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { loadArchive, search } from '../history';
import { sourceById } from '../sources';
import type { Article } from '../types';
import { timeAgo } from '../util';
import { IconBack } from './Icons';

const dayLabel = (t: number) => {
  const d = new Date(t);
  const today = new Date();
  const diff = Math.round((new Date(today.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86400000);
  if (diff === 0) return 'Heute';
  if (diff === 1) return 'Gestern';
  return d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
};

/** Search across all sources: what this device has seen plus the seven-day headline archive. */
export function SearchSheet({ history, sourceIds, onClose, onOpen }: { history: Article[]; sourceIds: Set<string>; onClose: () => void; onOpen: (a: Article) => void }) {
  const swipe = useSwipeBack(onClose);
  const [q, setQ] = useState('');
  const [archive, setArchive] = useState<Article[] | null>(null);
  const input = useRef<HTMLInputElement>(null);
  // Before the first paint, so typing right after the shortcut loses no letters.
  useLayoutEffect(() => input.current?.focus(), []);
  useEffect(() => {
    loadArchive().then(setArchive);
  }, []);
  const results = useMemo(() => search(q, [history, archive ?? []], sourceIds), [q, history, archive, sourceIds]);
  const groups = useMemo(() => {
    const g: [string, Article[]][] = [];
    for (const a of results) {
      const label = dayLabel(a.date);
      const last = g[g.length - 1];
      if (last && last[0] === label) last[1].push(a);
      else g.push([label, [a]]);
    }
    return g;
  }, [results]);

  return (
    <div class="reader search-sheet" role="dialog" aria-modal="true" aria-label="Suche" {...swipe}>
      <div class="search-bar glass-bar">
        <button class="icon-btn glass-btn" onClick={onClose} aria-label="Zurück"><IconBack /></button>
        <input ref={input} class="text-input search-input" type="search" enterkeyhint="search" placeholder="Nachrichten der letzten 7 Tage durchsuchen" aria-label="Suchbegriff" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
      </div>
      <div class="reader-scroll search-scroll">
        {!q.trim() ? (
          <p class="muted small pad intro">Sucht in den Schlagzeilen aller Quellen der letzten sieben Tage{archive === null ? ' (Archiv lädt …)' : ''}. Mehrere Wörter müssen alle vorkommen.</p>
        ) : results.length === 0 ? (
          <p class="muted pad intro">Keine Treffer für „{q.trim()}“.</p>
        ) : (
          <>
            <p class="muted small pad intro">{results.length === 200 ? 'Die neuesten 200 Treffer' : `${results.length} ${results.length === 1 ? 'Treffer' : 'Treffer'}`}</p>
            {groups.map(([label, items]) => (
              <section key={label}>
                <h2 class="group-title pad">{label}</h2>
                <div class="list">
                  {items.map((a) => (
                    <button key={a.id} class="card row" onClick={() => onOpen(a)}>
                      <div class="row-text">
                        <div class="meta">{sourceById(a.sourceId)?.name ?? a.sourceId} · {timeAgo(a.date)} {a.breaking && <span class="dot-breaking">Eilmeldung</span>}</div>
                        <div class="row-title">{a.title}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
