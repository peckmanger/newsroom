import { useEffect, useState } from 'preact/hooks';
import { get, set } from 'idb-keyval';
import type { Article } from './types';

// Forecasts come from Open-Meteo (https://open-meteo.com), free for non-commercial use, data under
// CC BY 4.0 (based on DWD and other national weather services). The app credits it on screen.

export interface Place {
  name: string;
  lat: number;
  lon: number;
}

/** State capitals, in the Tagesschau API's Bundesland order, as the default place for the weather. */
export const CAPITALS: Place[] = [
  { name: 'Stuttgart', lat: 48.78, lon: 9.18 }, { name: 'München', lat: 48.14, lon: 11.58 }, { name: 'Berlin', lat: 52.52, lon: 13.41 },
  { name: 'Potsdam', lat: 52.4, lon: 13.07 }, { name: 'Bremen', lat: 53.08, lon: 8.8 }, { name: 'Hamburg', lat: 53.55, lon: 9.99 },
  { name: 'Wiesbaden', lat: 50.08, lon: 8.24 }, { name: 'Schwerin', lat: 53.63, lon: 11.41 }, { name: 'Hannover', lat: 52.37, lon: 9.73 },
  { name: 'Düsseldorf', lat: 51.23, lon: 6.78 }, { name: 'Mainz', lat: 50, lon: 8.27 }, { name: 'Saarbrücken', lat: 49.23, lon: 7 },
  { name: 'Dresden', lat: 51.05, lon: 13.74 }, { name: 'Magdeburg', lat: 52.12, lon: 11.63 }, { name: 'Kiel', lat: 54.32, lon: 10.12 },
  { name: 'Erfurt', lat: 50.98, lon: 11.03 }
];

export type Sky = 'clear' | 'partly' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'thunder';

/** WMO weather codes as used by Open-Meteo. */
export function describe(code: number): { sky: Sky; label: string } {
  if (code === 0) return { sky: 'clear', label: 'Klar' };
  if (code <= 2) return { sky: 'partly', label: code === 1 ? 'Überwiegend klar' : 'Teils bewölkt' };
  if (code === 3) return { sky: 'cloudy', label: 'Bedeckt' };
  if (code <= 48) return { sky: 'fog', label: 'Nebel' };
  if (code <= 57) return { sky: 'drizzle', label: 'Nieselregen' };
  if (code <= 67) return { sky: 'rain', label: code >= 66 ? 'Gefrierender Regen' : 'Regen' };
  if (code <= 77) return { sky: 'snow', label: 'Schnee' };
  if (code <= 82) return { sky: 'rain', label: 'Regenschauer' };
  if (code <= 86) return { sky: 'snow', label: 'Schneeschauer' };
  return { sky: 'thunder', label: 'Gewitter' };
}

export interface Forecast {
  at: number;
  place: Place;
  current: { temp: number; code: number; wind: number; isDay: boolean };
  hours: { time: string; temp: number; code: number; rain: number }[];
  days: { date: string; code: number; max: number; min: number; rain: number }[];
}

export async function fetchForecast(place: Place): Promise<Forecast> {
  const q = new URLSearchParams({
    latitude: String(place.lat),
    longitude: String(place.lon),
    current: 'temperature_2m,weather_code,wind_speed_10m,is_day',
    hourly: 'temperature_2m,weather_code,precipitation_probability',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    timezone: 'auto',
    forecast_days: '7'
  });
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const j = await res.json();
  const nowIso = j.current.time as string;
  const start = Math.max(0, (j.hourly.time as string[]).findIndex((t) => t >= nowIso.slice(0, 13)));
  return {
    at: Date.now(),
    place,
    current: { temp: j.current.temperature_2m, code: j.current.weather_code, wind: j.current.wind_speed_10m, isDay: j.current.is_day === 1 },
    hours: (j.hourly.time as string[]).slice(start, start + 24).map((time, i) => ({
      time,
      temp: j.hourly.temperature_2m[start + i],
      code: j.hourly.weather_code[start + i],
      rain: j.hourly.precipitation_probability[start + i] ?? 0
    })),
    days: (j.daily.time as string[]).map((date, i) => ({
      date,
      code: j.daily.weather_code[i],
      max: j.daily.temperature_2m_max[i],
      min: j.daily.temperature_2m_min[i],
      rain: j.daily.precipitation_probability_max[i] ?? 0
    }))
  };
}

export async function searchPlaces(name: string): Promise<Place[]> {
  const q = new URLSearchParams({ name, count: '6', language: 'de', format: 'json' });
  const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${q}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const j = await res.json();
  return (j.results ?? []).map((r: { name: string; admin1?: string; country_code?: string; latitude: number; longitude: number }) => ({
    name: [r.name, r.admin1, r.country_code !== 'DE' ? r.country_code : ''].filter(Boolean).join(', '),
    lat: r.latitude,
    lon: r.longitude
  }));
}

const KEY = 'weather';

/** Last forecast at once (also offline), refreshed when older than 30 minutes. */
export function useForecast(place: Place) {
  const [data, setData] = useState<Forecast | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let alive = true;
    (async () => {
      const cached = await Promise.race([get<Forecast>(KEY).catch(() => undefined), new Promise<undefined>((r) => setTimeout(r, 1500))]);
      const same = cached && cached.place.lat === place.lat && cached.place.lon === place.lon;
      if (same && alive) setData(cached);
      if (same && Date.now() - cached.at < 30 * 60 * 1000) return;
      try {
        const f = await fetchForecast(place);
        if (alive) setData(f);
        set(KEY, f).catch(() => undefined);
      } catch {
        if (alive) setError(true);
      }
    })();
    return () => void (alive = false);
  }, [place.lat, place.lon]);
  return { data, error };
}

/** Tagesschau weather reports: shown in the weather section, not in the news feeds. */
export function isWeatherReport(a: Article): boolean {
  return a.sourceId === 'tagesschau' && (/\bwetter\b/i.test(a.topline ?? '') || /^(das )?wetter\b/i.test(a.title) || a.categories?.some((c) => /^wetter$/i.test(c)) === true);
}
