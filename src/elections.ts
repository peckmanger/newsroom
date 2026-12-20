/**
 * Elections that get a banner on Top-News. Only dates confirmed by the responsible authority are listed
 * (German dates: Bundeswahlleiterin, "Wahltermine", as of December 2026). Add new ones here.
 * `colors` are the flag colours, used as a gradient. `parliament` matches the DAWUM parliament name for polls.
 */
export interface Election {
  id: string;
  name: string;
  date: string; // YYYY-MM-DD
  kind: 'land' | 'bund' | 'europa' | 'national';
  colors: string[];
  parliament?: string;
  seats?: number;
  results: { label: string; url: string }[];
}

const LAND_RESULTS = { label: 'Amtliche Ergebnisse (Landeswahlleitung)', url: 'https://www.bundeswahlleiterin.de/service/landtagswahlen.html' };
const TV = [
  { label: 'Prognose und Hochrechnungen: ARD', url: 'https://www.tagesschau.de/wahl/' },
  { label: 'Prognose und Hochrechnungen: ZDF', url: 'https://www.zdf.de/nachrichten/politik/deutschland/wahlen' }
];

export const ELECTIONS: Election[] = [
  { id: 'sh-2027', name: 'Landtagswahl Schleswig-Holstein', date: '2027-04-18', kind: 'land', colors: ['#003da5', '#ffffff', '#d4213d'], parliament: 'Schleswig-Holstein', results: [LAND_RESULTS, ...TV] },
  { id: 'sl-2027', name: 'Landtagswahl Saarland', date: '2027-04-18', kind: 'land', colors: ['#1a1a1a', '#dd0000', '#ffce00', '#005ca8'], parliament: 'Saarland', results: [LAND_RESULTS, ...TV] },
  { id: 'nw-2027', name: 'Landtagswahl Nordrhein-Westfalen', date: '2027-04-25', kind: 'land', colors: ['#009036', '#ffffff', '#e2001a'], parliament: 'Nordrhein-Westfalen', results: [LAND_RESULTS, ...TV] },
  { id: 'hb-2027', name: 'Bürgerschaftswahl Bremen', date: '2027-05-30', kind: 'land', colors: ['#d4213d', '#ffffff', '#d4213d', '#ffffff'], parliament: 'Bremen', results: [LAND_RESULTS, ...TV] },
  { id: 'sk-2027', name: 'Parlamentswahl Slowakei', date: '2027-09-28', kind: 'national', colors: ['#ffffff', '#0b4ea2', '#ee1c25'], results: [{ label: 'Statistisches Amt der Slowakei', url: 'https://volby.statistics.sk/' }] },
  { id: 'ni-2027', name: 'Landtagswahl Niedersachsen', date: '2027-09-26', kind: 'land', colors: ['#1a1a1a', '#dd0000', '#ffce00'], parliament: 'Niedersachsen', results: [LAND_RESULTS, ...TV] },
  { id: 'us-2028', name: 'Präsidentschaftswahl USA', date: '2028-11-07', kind: 'national', colors: ['#b22234', '#ffffff', '#3c3b6e'], results: [{ label: 'US-Wahlkommission (EAC)', url: 'https://www.eac.gov/' }] }
];

const DAY = 24 * 60 * 60 * 1000;

/** The election to announce: from three days before until two days after election day. */
export function currentElection(now = Date.now(), list = ELECTIONS): (Election & { phase: 'soon' | 'today' | 'after'; days: number }) | null {
  for (const e of [...list].sort((a, b) => a.date.localeCompare(b.date))) {
    const day = new Date(`${e.date}T00:00:00`).getTime();
    const days = Math.floor((day - now) / DAY) + 1;
    if (now < day - 3 * DAY || now > day + 3 * DAY) continue;
    const phase = now < day ? 'soon' : now < day + DAY ? 'today' : 'after';
    return { ...e, phase, days };
  }
  return null;
}
