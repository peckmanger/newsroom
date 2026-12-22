import { useSwipeBack } from '../swipe';
import { useEffect, useRef, useState } from 'preact/hooks';
import { store } from '../storage';
import type { Article } from '../types';
import { timeAgo } from '../util';
import { CAPITALS, describe, searchPlaces, useForecast, type Place, type Sky } from '../weather';
import { IconBack } from './Icons';

/** Animated weather symbol, drawn in the app's own style. Motion stops when Reduce Motion is on. */
export function WeatherIcon({ code, size = 48, night = false }: { code: number; size?: number; night?: boolean }) {
  const sky: Sky = describe(code).sky;
  const sun = (sky === 'clear' || sky === 'partly') && (
    night ? (
      <path class="wx-moon" d="M40 14a14 14 0 1 0 12 20a11 11 0 0 1-12-20z" />
    ) : (
      <g class="wx-sun">
        <circle cx="34" cy="28" r="10" />
        <g class="wx-rays">{[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <line key={a} x1="34" y1="11" x2="34" y2="6" transform={`rotate(${a} 34 28)`} />)}</g>
      </g>
    )
  );
  const cloud = sky !== 'clear' && <path class={`wx-cloud ${sky === 'partly' ? 'small' : ''}`} d="M20 50h28a10 10 0 0 0 0-20a14 14 0 0 0-27-3a11 11 0 0 0-1 23z" />;
  const drops = (sky === 'rain' || sky === 'drizzle' || sky === 'thunder') && (
    <g class="wx-rain">{[22, 32, 42].map((x, i) => <line key={x} x1={x} y1="54" x2={x - 3} y2={sky === 'drizzle' ? 58 : 62} style={{ animationDelay: `${i * 0.25}s` }} />)}</g>
  );
  const flakes = sky === 'snow' && <g class="wx-snow">{[22, 32, 42].map((x, i) => <circle key={x} cx={x} cy="57" r="2" style={{ animationDelay: `${i * 0.4}s` }} />)}</g>;
  const bolt = sky === 'thunder' && <path class="wx-bolt" d="M34 48l-6 10h6l-3 8 9-12h-6l3-6z" />;
  const fog = sky === 'fog' && <g class="wx-fog"><line x1="14" y1="56" x2="54" y2="56" /><line x1="18" y1="62" x2="50" y2="62" /></g>;
  return (
    <svg class="wx" width={size} height={size} viewBox="0 0 68 68" role="img" aria-label={describe(code).label}>
      {sun}{cloud}{drops}{flakes}{bolt}{fog}
    </svg>
  );
}

const fmt = (n: number) => `${Math.round(n)}°`;
const dayName = (iso: string, i: number) => (i === 0 ? 'Heute' : new Date(`${iso}T12:00:00`).toLocaleDateString('de-DE', { weekday: 'short' }));

export function placeFor(region: number, chosen: Place | null): Place {
  return chosen ?? CAPITALS[region - 1] ?? CAPITALS[2];
}

/** Compact weather row for the top of the Top tab. */
export function WeatherCard({ place, onOpen }: { place: Place; onOpen: () => void }) {
  const { data } = useForecast(place);
  if (!data) return null;
  const d = describe(data.current.code);
  const today = data.days[0];
  return (
    <button class="weather-card glass" onClick={onOpen} aria-label={`Wetter in ${place.name}: ${d.label}, ${fmt(data.current.temp)}. Vorhersage öffnen`}>
      <WeatherIcon code={data.current.code} size={44} night={!data.current.isDay} />
      <div class="weather-card-text">
        <div class="weather-card-temp">{fmt(data.current.temp)} <span class="muted">{d.label}</span></div>
        <div class="muted small">{place.name} · H {fmt(today.max)} T {fmt(today.min)}</div>
      </div>
      <span class="chev" aria-hidden="true">›</span>
    </button>
  );
}

/** Current temperature for the desktop sidebar. */
export function WeatherLine({ place }: { place: Place }) {
  const { data } = useForecast(place);
  return <>{data ? fmt(data.current.temp) : ''}</>;
}

function PlacePicker({ onPick }: { onPick: (p: Place | null) => void }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Place[]>([]);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    clearTimeout(timer.current);
    if (q.trim().length < 2) return setResults([]);
    timer.current = window.setTimeout(() => searchPlaces(q.trim()).then(setResults).catch(() => setResults([])), 300);
  }, [q]);
  const locate = () =>
    navigator.geolocation?.getCurrentPosition(
      (pos) => onPick({ name: 'Mein Standort', lat: Math.round(pos.coords.latitude * 100) / 100, lon: Math.round(pos.coords.longitude * 100) / 100 }),
      () => alert('Standort nicht verfügbar. Erlaube den Zugriff in den Einstellungen deines Geräts oder suche einen Ort.')
    );
  return (
    <div class="place-picker">
      <input class="text-input" type="search" placeholder="Ort suchen" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} aria-label="Ort suchen" />
      <div class="btn-row">
        <button class="btn" onClick={locate}>Meinen Standort verwenden</button>
        <button class="btn" onClick={() => onPick(null)}>Hauptstadt meines Bundeslands</button>
      </div>
      {results.map((p) => <button key={`${p.lat},${p.lon}`} class="place-row" onClick={() => onPick(p)}>{p.name}</button>)}
    </div>
  );
}

/** Full forecast: now, next 24 hours, 7 days, plus the Tagesschau weather reports as links. */
export function WeatherSheet({ place, reports, onClose, onOpenReport }: { place: Place; reports: Article[]; onClose: () => void; onOpenReport: (a: Article) => void }) {
  const swipe = useSwipeBack(onClose);
  const { data, error } = useForecast(place);
  const [picking, setPicking] = useState(false);
  const d = data && describe(data.current.code);
  return (
    <div class={`reader weather-sheet sky-${d?.sky ?? 'cloudy'} ${data && !data.current.isDay ? 'night' : ''}`} role="dialog" aria-modal="true" aria-label={`Wetter in ${place.name}`} {...swipe}>
      <div class="reader-bar">
        <button class="icon-btn glass-btn" onClick={onClose} aria-label="Zurück"><IconBack /></button>
        <button class="btn glass-btn" onClick={() => setPicking(!picking)}>{picking ? 'Fertig' : 'Ort ändern'}</button>
      </div>
      <div class="reader-scroll">
        <div class="reader-content">
          {picking && <PlacePicker onPick={(p) => { store.setSettings({ weatherPlace: p }); setPicking(false); }} />}
          <div class="wx-now">
            <div class="wx-place">{place.name}</div>
            {data ? (
              <>
                <WeatherIcon code={data.current.code} size={120} night={!data.current.isDay} />
                <div class="wx-temp">{fmt(data.current.temp)}</div>
                <div class="wx-label">{d!.label} · Wind {Math.round(data.current.wind)} km/h</div>
                <div class="wx-hl">H {fmt(data.days[0].max)}  T {fmt(data.days[0].min)}</div>
              </>
            ) : (
              <p class="muted">{error ? 'Wetter gerade nicht verfügbar.' : 'Lädt …'}</p>
            )}
          </div>
          {data && (
            <>
              <section class="wx-panel glass">
                <h2 class="group-title">Nächste 24 Stunden</h2>
                <div class="wx-hours">
                  {data.hours.map((h, i) => (
                    <div key={h.time} class="wx-hour">
                      <span class="small">{i === 0 ? 'Jetzt' : `${h.time.slice(11, 13)} Uhr`}</span>
                      <WeatherIcon code={h.code} size={30} night={Number(h.time.slice(11, 13)) < 7 || Number(h.time.slice(11, 13)) > 18} />
                      <strong>{fmt(h.temp)}</strong>
                      {h.rain >= 20 && <span class="wx-rainpct">{h.rain} %</span>}
                    </div>
                  ))}
                </div>
              </section>
              <section class="wx-panel glass">
                <h2 class="group-title">7 Tage</h2>
                {data.days.map((day, i) => {
                  const lo = Math.min(...data.days.map((x) => x.min)), hi = Math.max(...data.days.map((x) => x.max));
                  return (
                    <div key={day.date} class="wx-day">
                      <span class="wx-dayname">{dayName(day.date, i)}</span>
                      <WeatherIcon code={day.code} size={28} />
                      <span class="wx-rainpct">{day.rain >= 20 ? `${day.rain} %` : ''}</span>
                      <span class="muted">{fmt(day.min)}</span>
                      <span class="wx-bar" aria-hidden="true"><span style={{ left: `${((day.min - lo) / Math.max(1, hi - lo)) * 100}%`, right: `${100 - ((day.max - lo) / Math.max(1, hi - lo)) * 100}%` }} /></span>
                      <span>{fmt(day.max)}</span>
                    </div>
                  );
                })}
              </section>
            </>
          )}
          {reports.length > 0 && (
            <section class="wx-panel glass">
              <h2 class="group-title">Wetterberichte der Tagesschau</h2>
              {reports.map((a) => (
                <button key={a.id} class="place-row" onClick={() => onOpenReport(a)}>
                  <span class="muted small">{timeAgo(a.date)}</span><br />{a.title}
                </button>
              ))}
            </section>
          )}
          <p class="muted small credit">
            Wetterdaten: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a> (CC BY 4.0), Grundlage u. a. Deutscher Wetterdienst.
            {data && ` Stand ${timeAgo(data.at)}.`}
          </p>
        </div>
      </div>
    </div>
  );
}
