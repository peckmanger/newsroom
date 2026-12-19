import DOMPurify from 'dompurify';
import { useEffect, useState } from 'preact/hooks';
import { loadBody } from '../feeds';
import { sourceById } from '../sources';
import { store, useStore } from '../storage';
import type { Article, Block } from '../types';
import { readingMinutes, timeAgo } from '../util';
import { IconBack, IconBookmark, IconExternal, IconShare } from './Icons';

const clean = (html: string) =>
  DOMPurify.sanitize(html, {
    ALLOWED_TAGS: ['p', 'a', 'strong', 'b', 'em', 'i', 'ul', 'ol', 'li', 'br', 'h2', 'h3', 'blockquote', 'figure', 'figcaption', 'img'],
    ALLOWED_ATTR: ['href', 'src', 'alt']
  });

function BlockView({ b }: { b: Block }) {
  const html = { __html: clean(b.html) };
  if (b.kind === 'h') return <h2 dangerouslySetInnerHTML={html} />;
  if (b.kind === 'quote') return <blockquote dangerouslySetInnerHTML={html} />;
  if (b.kind === 'list') return <ul dangerouslySetInnerHTML={html} />;
  return <div class="block" dangerouslySetInnerHTML={html} />;
}

export function Reader({ article, onClose }: { article: Article; onClose: () => void }) {
  const source = sourceById(article.sourceId);
  const proxyUrl = useStore(() => store.settings().proxyUrl);
  const saved = useStore(() => store.saved().some((s) => s.id === article.id));
  const [body, setBody] = useState<Block[] | undefined>(article.body);
  const [loading, setLoading] = useState(!article.body && !!article.detailsUrl);

  useEffect(() => {
    store.markRead(article.id);
    if (article.body || !article.detailsUrl) return;
    loadBody(article, proxyUrl)
      .then(setBody)
      .catch(() => setBody(undefined))
      .finally(() => setLoading(false));
  }, [article.id]);

  // Links inside articles open in a new tab instead of replacing the app.
  const onBodyClick = (e: MouseEvent) => {
    const a = (e.target as HTMLElement).closest('a');
    if (a?.href) {
      e.preventDefault();
      window.open(a.href, '_blank', 'noopener');
    }
  };

  const share = () => {
    if (navigator.share) navigator.share({ title: article.title, url: article.link }).catch(() => undefined);
    else navigator.clipboard?.writeText(article.link);
  };

  const text = body?.map((b) => b.html.replace(/<[^>]+>/g, ' ')).join(' ') ?? '';

  return (
    <div class="reader" role="dialog" aria-modal="true" aria-label={article.title}>
      <div class="reader-bar">
        <button class="icon-btn" onClick={onClose} aria-label="Zurück"><IconBack /></button>
        <div class="reader-actions">
          <button class="icon-btn" onClick={() => store.toggleSaved({ ...article, body })} aria-label={saved ? 'Nicht mehr merken' : 'Merken'} aria-pressed={saved}>
            <IconBookmark filled={saved} />
          </button>
          <button class="icon-btn" onClick={share} aria-label="Teilen"><IconShare /></button>
        </div>
      </div>
      <article class="reader-scroll" onClick={onBodyClick}>
        {article.image && <img class="reader-img" src={article.image} alt="" />}
        <div class="reader-content">
          <div class="meta">
            {article.breaking && <span class="dot-breaking">Eilmeldung</span>} {source?.name} · {timeAgo(article.date)}
            {body && ` · ${readingMinutes(text)} Min. lesen`}
          </div>
          {article.topline && <div class="topline">{article.topline}</div>}
          <h1>{article.title}</h1>
          {loading && <p class="muted">Artikel wird geladen …</p>}
          {body ? body.map((b, i) => <BlockView key={i} b={b} />) : !loading && article.summary && <p class="lead">{article.summary}</p>}
          <a class="read-on" href={article.link} target="_blank" rel="noopener">
            {body ? `Original bei ${source?.name ?? 'der Quelle'}` : `Weiterlesen bei ${source?.name ?? 'der Quelle'}`} <IconExternal />
          </a>
        </div>
      </article>
    </div>
  );
}
