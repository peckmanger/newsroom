import DOMPurify from 'dompurify';
import { useEffect, useState } from 'preact/hooks';
import { usePicture } from '../symbols';
import { useSwipeBack } from '../swipe';
import { loadTagesschauText } from '../feeds';
import { sourceById } from '../sources';
import { store, useStore } from '../storage';
import type { Article, Block } from '../types';
import { timeAgo } from '../util';
import { IconBack, IconBookmark, IconExternal, IconShare } from './Icons';

const clean = (html: string) => DOMPurify.sanitize(html, { ALLOWED_TAGS: ['p', 'a', 'strong', 'b', 'em', 'i', 'ul', 'ol', 'li', 'br'], ALLOWED_ATTR: ['href'] });

function BlockView({ b }: { b: Block }) {
  if (b.kind === 'img') return (
    <figure class="art-fig">
      <img src={b.src} alt={b.alt} loading="lazy" decoding="async" />
      {b.caption && <figcaption>{b.caption}</figcaption>}
    </figure>
  );
  if (b.kind === 'video') return (
    <figure class="art-fig">
      <video src={b.src} poster={b.poster} controls playsInline preload="none" />
      {b.title && <figcaption>{b.title}</figcaption>}
    </figure>
  );
  const html = { __html: clean(b.html) };
  if (b.kind === 'h') return <h2 dangerouslySetInnerHTML={html} />;
  if (b.kind === 'quote') return <blockquote dangerouslySetInnerHTML={html} />;
  if (b.kind === 'list') return <ul dangerouslySetInnerHTML={html} />;
  return <p class="block" dangerouslySetInnerHTML={html} />;
}

/**
 * One story: headline, teaser and a link to the outlet. Tagesschau articles also show their text,
 * images and videos, loaded on the device from the Tagesschau API when opened. Other outlets
 * stay at headline, teaser and link.
 */
export function Reader({ article, others = [], preview = false, onClose, onOpen }: { article: Article; others?: Article[]; /** Shown without being chosen (desktop): do not mark as read. */ preview?: boolean; onClose: () => void; onOpen?: (a: Article) => void }) {
  const source = sourceById(article.sourceId);
  const saved = useStore(() => store.saved().some((s) => s.id === article.id));

  useEffect(() => { if (!preview) store.markRead(article.id); }, [article.id, preview]);

  const proxyUrl = useStore(() => store.settings().proxyUrl);
  const [body, setBody] = useState<Block[] | null | undefined>(article.detailsUrl ? undefined : null);
  useEffect(() => {
    if (!article.detailsUrl) return setBody(null);
    setBody(undefined);
    let live = true;
    loadTagesschauText(article, proxyUrl).then((b) => live && setBody(b ?? null)).catch(() => live && setBody(null));
    return () => { live = false; };
  }, [article.id]);

  // Links inside the text open in a new tab instead of replacing the app.
  const onBodyClick = (e: MouseEvent) => {
    const a = (e.target as HTMLElement).closest('a');
    if (a?.href) { e.preventDefault(); window.open(a.href, '_blank', 'noopener'); }
  };

  const swipe = useSwipeBack(onClose);
  const pic = usePicture(article);
  const showPic = pic && body !== undefined && !body?.some((b) => b.kind === 'img');

  const share = () => {
    if (navigator.share) navigator.share({ title: article.title, url: article.link }).catch(() => undefined);
    else navigator.clipboard?.writeText(article.link);
  };

  return (
    <div class="reader" role="dialog" aria-modal="true" aria-label={article.title} {...swipe}>
      <div class="reader-bar glass">
        <button class="icon-btn glass-btn" onClick={onClose} aria-label="Zurück"><IconBack /></button>
        <div class="reader-actions">
          <button class="icon-btn glass-btn" onClick={() => store.toggleSaved(article)} aria-label={saved ? 'Nicht mehr merken' : 'Merken'} aria-pressed={saved}>
            <IconBookmark filled={saved} />
          </button>
          <button class="icon-btn glass-btn" onClick={share} aria-label="Teilen"><IconShare /></button>
        </div>
      </div>
      <article class="reader-scroll">
        <div class="reader-content">
          <div class="meta">
            {article.breaking && <span class="dot-breaking">Eilmeldung</span>} {source?.name} · {timeAgo(article.date)}
          </div>
          {article.topline && <div class="topline">{article.topline}</div>}
          <h1>{article.title}</h1>
          {showPic && (
            <figure class="art-fig reader-pic">
              <img class={pic.symbol === 'Archivbild' ? 'is-face' : undefined} src={pic.src} alt={pic.alt} decoding="async" />
              <figcaption class="muted small">
                {pic.symbol && <span class="symbol-tag">{pic.symbol}</span>}{' '}
                {pic.link ? <a href={pic.link} target="_blank" rel="noopener">{pic.credit}</a> : pic.credit}
                {pic.licenceUrl && <> · <a href={pic.licenceUrl} target="_blank" rel="license noopener">Lizenz {pic.licence}</a></>}
              </figcaption>
            </figure>
          )}
          {article.summary && !body && <p class="lead">{article.summary}</p>}
          {body === undefined && <p class="muted">Text wird geladen …</p>}
          {body && <div class="article-body" onClick={onBodyClick}>{body.map((b, i) => <BlockView key={i} b={b} />)}</div>}
          <a class="read-on" href={article.link} target="_blank" rel="noopener">
            {body ? `Bei ${source?.name ?? 'der Quelle'} öffnen` : `Artikel bei ${source?.name ?? 'der Quelle'} lesen`} <IconExternal />
          </a>
          {others.length > 0 && (
            <section class="perspectives">
              <h2 class="group-title">{others.length === 1 ? 'Eine weitere Perspektive' : `${others.length} weitere Perspektiven`}</h2>
              <p class="muted small">Weitere Berichte über dieselbe Geschichte.</p>
              {others.map((o) => (
                <button key={o.id} class="perspective" onClick={() => onOpen?.(o)}>
                  <span class="meta">{sourceById(o.sourceId)?.name} · {timeAgo(o.date)}</span>
                  <span class="perspective-title">{o.title}</span>
                  {o.summary && <span class="perspective-sum">{o.summary}</span>}
                </button>
              ))}
            </section>
          )}
          <p class="muted small credit">{body ? `Text: ${source?.name ?? 'tagesschau.de'}, Bilder und Videos mit Quellenangabe, geladen über die Tagesschau-Schnittstelle.` : `Überschrift und Anriss: ${source?.name}. Der vollständige Artikel erscheint auf der Seite der Redaktion.`}</p>
        </div>
      </article>
    </div>
  );
}
