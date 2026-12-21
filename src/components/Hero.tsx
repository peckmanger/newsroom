import type { ComponentChildren } from 'preact';

export type Art = 'ukraine' | 'polls' | 'energy' | 'rail' | 'top' | 'wind' | 'sun' | 'leaf' | 'grid' | 'gas' | 'fuel' | 'clock' | 'route' | 'station';

/**
 * Line illustrations drawn for this app (no outside artwork). They sit in section headers and
 * next to chart titles, in the section's accent colour.
 */
export function Illustration({ art, class: cls = '' }: { art: Art; class?: string }) {
  const common = { class: `illu ${cls}`, viewBox: '0 0 120 90', fill: 'none', 'aria-hidden': true as const };
  switch (art) {
    case 'ukraine':
      // A calm landscape: wheat field rows under a wide sky with a sun.
      return (
        <svg {...common}>
          <circle cx="86" cy="28" r="12" class="illu-fill" />
          <path d="M6 58c18-6 36-6 54 0s36 6 54 0" />
          <path d="M6 68c18-5 36-5 54 0s36 5 54 0" />
          <path d="M6 78c18-4 36-4 54 0s36 4 54 0" />
          <path d="M22 58v-14M22 48l-4-4M22 48l4-4M22 52l-4-4M22 52l4-4" />
          <path d="M38 56v-12M38 47l-3-3M38 47l3-3M38 51l-3-3M38 51l3-3" />
        </svg>
      );
    case 'polls':
      // Ballot box with a folded paper.
      return (
        <svg {...common}>
          <path d="M44 22h32l-4 18H48z" class="illu-fill" />
          <path d="M54 30l5 4 8-9" />
          <rect x="26" y="40" width="68" height="38" rx="6" />
          <path d="M42 48h36" />
          <path d="M60 60v10M54 66h12" />
        </svg>
      );
    case 'energy':
      // Wind turbine beside a sun and a solar panel.
      return (
        <svg {...common}>
          <circle cx="92" cy="22" r="9" class="illu-fill" />
          <path d="M92 6v4M92 34v4M76 22h4M104 22h4M81 11l3 3M100 30l3 3M81 33l3-3M100 14l3-3" />
          <path d="M40 34l-2 46h6l-2-46" />
          <circle cx="41" cy="32" r="3" class="illu-fill" />
          <path d="M41 32L41 8M41 32l20 12M41 32L21 44" />
          <path d="M66 62h40l-6 16H60z" />
          <path d="M73 62l-3 16M86 62l-3 16M64 70h40" />
        </svg>
      );
    case 'rail':
      return (
        <svg {...common}>
          <rect x="30" y="14" width="60" height="50" rx="12" />
          <path d="M30 38h60" />
          <rect x="38" y="20" width="18" height="12" rx="3" class="illu-fill" />
          <rect x="64" y="20" width="18" height="12" rx="3" class="illu-fill" />
          <circle cx="44" cy="52" r="4" />
          <circle cx="76" cy="52" r="4" />
          <path d="M40 64l-10 16M80 64l10 16M14 80h92M34 74h52" />
        </svg>
      );
    case 'top':
      return (
        <svg {...common}>
          <rect x="22" y="14" width="76" height="62" rx="8" />
          <path d="M32 28h40M32 38h56M32 46h56M32 54h36" />
          <path d="M80 60l4 8 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z" class="illu-fill" />
        </svg>
      );
    case 'wind':
      return (
        <svg {...common}>
          <path d="M58 36l-2 44h6l-2-44" />
          <circle cx="59" cy="34" r="3" class="illu-fill" />
          <path d="M59 34V8M59 34l22 13M59 34L37 47" />
          <path d="M8 60c10-4 18 4 28 0M84 22c8-3 14 3 22 0" />
        </svg>
      );
    case 'sun':
      return (
        <svg {...common}>
          <circle cx="60" cy="40" r="14" class="illu-fill" />
          <path d="M60 14v6M60 60v6M34 40h6M80 40h6M42 22l4 4M74 54l4 4M42 58l4-4M74 26l4-4" />
          <path d="M30 76h60" />
        </svg>
      );
    case 'leaf':
      return (
        <svg {...common}>
          <path d="M30 70C30 36 56 18 92 18c0 36-20 56-54 56" class="illu-fill" />
          <path d="M30 70L74 34" />
        </svg>
      );
    case 'grid':
      // Power pylon.
      return (
        <svg {...common}>
          <path d="M60 10L44 80M60 10l16 70M48 34h24M40 26h40M46 50h28M52 34l16 16M68 34L52 50M50 50l-4 30M70 50l4 30" />
          <path d="M40 26l-4 6M80 26l4 6" />
          <circle cx="60" cy="10" r="3" class="illu-fill" />
        </svg>
      );
    case 'gas':
      return (
        <svg {...common}>
          <ellipse cx="60" cy="24" rx="30" ry="8" />
          <path d="M30 24v40c0 4 14 8 30 8s30-4 30-8V24" />
          <path d="M30 48c0 4 14 8 30 8s30-4 30-8" class="illu-fill" />
        </svg>
      );
    case 'clock':
      return (
        <svg {...common}>
          <circle cx="60" cy="45" r="30" class="illu-fill" />
          <path d="M60 25v20l13 9M60 9v6M48 9h24" />
        </svg>
      );
    case 'route':
      return (
        <svg {...common}>
          <circle cx="22" cy="66" r="7" class="illu-fill" />
          <circle cx="98" cy="24" r="7" class="illu-fill" />
          <path d="M29 66h30c12 0 12-20 0-20H50c-12 0-12-22 0-22h41" stroke-dasharray="6 6" />
        </svg>
      );
    case 'station':
      return (
        <svg {...common}>
          <path d="M22 80V38l38-24 38 24v42" />
          <rect x="44" y="46" width="32" height="34" rx="4" class="illu-fill" />
          <circle cx="60" cy="32" r="6" />
          <path d="M60 29v3l2 2M14 80h92" />
        </svg>
      );
    case 'fuel':
      return (
        <svg {...common}>
          <rect x="34" y="16" width="36" height="62" rx="6" />
          <rect x="40" y="24" width="24" height="16" rx="3" class="illu-fill" />
          <path d="M70 34l12 8v26a5 5 0 0010 0V36l-8-8M28 78h48" />
        </svg>
      );
  }
}

/** Header of a section page: kicker, title, short line, an illustration and the accent colour. */
export function SectionHero({ kicker, title, sub, art, accent, children }: { kicker: string; title: string; sub?: string; art: Art; accent: string; children?: ComponentChildren }) {
  return (
    <header class="section-hero" style={{ '--accent-c': accent } as any}>
      <div class="section-hero-in">
        <div class="section-hero-text">
          <div class="section-kicker">{kicker}</div>
          <h1 class="section-title-big">{title}</h1>
          {sub && <p class="section-sub">{sub}</p>}
        </div>
        <Illustration art={art} class="section-illu" />
      </div>
      {children && <div class="section-hero-extra">{children}</div>}
    </header>
  );
}

/** Entry to a section on Top-News: illustration, title and one line. */
export function SectionTile({ art, accent, title, sub, onOpen }: { art: Art; accent: string; title: string; sub: ComponentChildren; onOpen: () => void }) {
  return (
    <button class="section-tile glass" style={{ '--accent-c': accent } as any} onClick={onOpen}>
      <Illustration art={art} class="tile-illu" />
      <span class="tile-title">{title}</span>
      <span class="tile-sub">{sub}</span>
    </button>
  );
}
