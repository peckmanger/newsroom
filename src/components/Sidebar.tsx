import type { ComponentChildren } from 'preact';
import { BUNDESLAENDER, sourceById } from '../sources';
import { todayLabel } from '../util';
import type { Place } from '../weather';
import { initials } from './Cards';
import { CONFLICT_ACCENT } from './Conflicts';
import { EnergyLine } from './Energy';
import { Illustration, type Art } from './Hero';
import { IconBolt, IconBookmark, IconFeed, IconGlobe, IconSearch, IconSettings, IconStar, IconTrophy } from './Icons';
import { RailLine } from './Rail';
import { WeatherLine } from './Weather';

export type SidebarTab = 'top' | 'feed' | 'breaking' | 'sport' | 'saved' | 'settings';
export type SidebarSection = 'search' | 'tstop' | 'conflicts' | 'polls' | 'energy' | 'rail' | 'weather' | 'globe';

interface Props {
  tab: SidebarTab;
  section: string | null;
  chip: string;
  favoriteIds: string[];
  /** The other source tabs. */
  sourceIds: string[];
  showWeather: boolean;
  region: number;
  place: Place;
  breakingNow: boolean;
  hasTsTop: boolean;
  onTab: (t: SidebarTab) => void;
  onSection: (s: SidebarSection) => void;
  onSource: (chip: string) => void;
}

const SHORTCUT = /Mac|iPad|iPhone/.test(navigator.platform) ? '⌘K' : 'Strg K';

function Item({ on, icon, label, extra, onClick }: { on: boolean; icon: ComponentChildren; label: string; extra?: ComponentChildren; onClick: () => void }) {
  return (
    <button class={`side-item ${on ? 'on' : ''}`} aria-current={on ? 'page' : undefined} onClick={onClick}>
      <span class="side-icon">{icon}</span>
      <span class="side-label">{label}</span>
      {extra && <span class="side-extra">{extra}</span>}
    </button>
  );
}

const Art = ({ art, accent }: { art: Art; accent: string }) => <span class="side-art" style={{ '--accent-c': accent } as any}><Illustration art={art} /></span>;
const Avatar = ({ name }: { name: string }) => <span class="fcard-avatar">{initials(name)}</span>;

/** Desktop navigation: tabs, sections and sources in one column. Replaces the tab bar, tiles and source tabs. */
export function Sidebar({ tab, section, chip, favoriteIds, sourceIds, showWeather, region, place, breakingNow, hasTsTop, onTab, onSection, onSource }: Props) {
  // A section open in the article column is the current place; otherwise it is the list.
  const inList = !section;
  const sourceItem = (id: string) => {
    const name = sourceById(id)?.name ?? id;
    return <Item key={id} on={inList && tab === 'feed' && chip === id} icon={<Avatar name={name} />} label={name} onClick={() => onSource(id)} />;
  };
  return (
    <nav class="sidebar glass" aria-label="Hauptnavigation">
      <div class="side-top">
        <div class="date">{todayLabel()}</div>
        <div class="side-name">Newsroom</div>
      </div>
      <button class={`side-search ${section === 'search' ? 'on' : ''}`} onClick={() => onSection('search')} aria-keyshortcuts="Meta+K Control+K">
        <IconSearch /><span class="side-label">Suchen</span><kbd aria-hidden="true">{SHORTCUT}</kbd>
      </button>
      <div class="side-scroll">
        <Item on={inList && tab === 'top'} icon={<IconStar />} label="Top-News" onClick={() => onTab('top')} />
        <Item on={inList && tab === 'feed' && chip === 'all'} icon={<IconFeed />} label="Feed" onClick={() => onSource('all')} />
        <Item on={inList && tab === 'breaking'} icon={<IconBolt />} label="Eilmeldungen" extra={breakingNow && <span class="side-dot" role="img" aria-label="Neue Eilmeldung" />} onClick={() => onTab('breaking')} />
        <Item on={tab === 'sport' && (inList || section === 'sport')} icon={<IconTrophy />} label="Sport" onClick={() => onTab('sport')} />
        <Item on={inList && tab === 'saved'} icon={<IconBookmark />} label="Gespeichert" onClick={() => onTab('saved')} />

        <h2 class="side-head">Bereiche</h2>
        {hasTsTop && <Item on={section === 'tstop'} icon={<Art art="top" accent="#1d4ed8" />} label="Tagesschau-Top" onClick={() => onSection('tstop')} />}
        <Item on={section === 'conflicts' || section === 'conflict'} icon={<Art art="conflict" accent={CONFLICT_ACCENT} />} label="Konflikte &amp; Kriege" onClick={() => onSection('conflicts')} />
        <Item on={section === 'polls'} icon={<Art art="polls" accent="#7c3aed" />} label="Umfragen" onClick={() => onSection('polls')} />
        <Item on={section === 'energy'} icon={<Art art="energy" accent="#0d9488" />} label="Energie" extra={<EnergyLine />} onClick={() => onSection('energy')} />
        <Item on={section === 'rail'} icon={<Art art="rail" accent="#d97706" />} label="Bahn" extra={<RailLine />} onClick={() => onSection('rail')} />
        {showWeather && <Item on={section === 'weather'} icon={<Art art="sun" accent="#b77900" />} label="Wetter" extra={<WeatherLine place={place} />} onClick={() => onSection('weather')} />}
        <Item on={section === 'globe'} icon={<IconGlobe />} label="Globus" onClick={() => onSection('globe')} />

        {favoriteIds.length > 0 && <h2 class="side-head">Lieblingsquellen</h2>}
        {favoriteIds.map(sourceItem)}

        <h2 class="side-head">Quellen</h2>
        {region > 0 && <Item on={inList && tab === 'feed' && chip === 'region'} icon={<Avatar name={BUNDESLAENDER[region - 1]} />} label={BUNDESLAENDER[region - 1]} onClick={() => onSource('region')} />}
        {sourceIds.map(sourceItem)}
      </div>
      <div class="side-foot">
        <Item on={inList && tab === 'settings'} icon={<IconSettings />} label="Einstellungen" onClick={() => onTab('settings')} />
      </div>
    </nav>
  );
}
