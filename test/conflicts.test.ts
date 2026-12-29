import { describe, expect, it } from 'vitest';
import { isActive, isCovered, KNOWN, matchesNews, newPairs, type Headline } from '../src/conflictlist';
import { joinConflicts } from '../src/conflicts';
// @ts-expect-error plain JS module
import { areasOf, buildList, conflictOf, eventsOf, parseCsv, townsOf, wikiWars } from '../scripts/fetch-conflicts.mjs';

const DAY = 86400000;
const now = Date.parse('2026-12-29T08:00:00Z');
const rule = (id: string) => KNOWN.find((k) => k.id === id)!.news;
const heads = (titles: string[], age = 0): Headline[] => titles.map((t, i) => ({ s: `s${i}`, t, d: now - age }));
const ev = (o: object) => ({ id: String(Math.random()), type: 1, a: 'Government of Sudan', b: 'RSF', country: 'Sudan', lat: 13.6, lon: 25.3, prec: 1, place: 'Al-Fashir town', t: now - 40 * DAY, n: 150, ...o });

describe('stories of a conflict', () => {
  it('keeps Sudan and South Sudan apart', () => {
    expect(matchesNews(rule('sudan'), { title: 'UN warns of reports from South Sudan' })).toBe(false);
    expect(matchesNews(rule('suedsudan'), { title: 'Neue Kämpfe im Südsudan' })).toBe(true);
    expect(matchesNews(rule('sudan'), { title: 'Sudan: RSF greift Al-Ubaid an' })).toBe(true);
  });
  it('asks for a word of war where a country is often in the news', () => {
    expect(matchesNews(rule('iran'), { title: 'Iran qualifiziert sich für die WM' })).toBe(false);
    expect(matchesNews(rule('iran'), { title: 'US missile hits Iranian port' })).toBe(true);
    expect(matchesNews(rule('kaschmir'), { title: 'India win against Australia after bomb threat' })).toBe(false);
  });
});

describe('when a conflict is shown', () => {
  it('drops it after five months without news or enough deaths', () => {
    expect(isActive('civil', { deaths: 0, lastNews: now - 149 * DAY }, now)).toBe(true);
    expect(isActive('civil', { deaths: 20, lastNews: now - 151 * DAY }, now)).toBe(false);
    expect(isActive('civil', { deaths: 400 }, now)).toBe(true);
    expect(isActive('inter', { deaths: 25 }, now)).toBe(true);
    expect(isActive('inter', { deaths: 6 }, now)).toBe(false);
  });
});

describe('new conflicts between states', () => {
  const strikes = ['US strikes Venezuela', 'USA greifen Venezuela an', 'Luftangriff der USA auf Venezuela', 'US airstrike hits Venezuelan port', 'Trump: strikes on Venezuela go on', 'Venezuela says US attacked Caracas', 'Militärschlag der USA gegen Venezuela'];
  it('finds a pair that several outlets report, attacker first', () => {
    const [p] = newPairs(heads(strikes));
    expect([p.a, p.b]).toEqual(['us', 've']);
  });
  it('ignores one outlet, trade wars, deals and sport', () => {
    expect(newPairs(heads(strikes).map((h) => ({ ...h, s: 'one' })))).toEqual([]);
    expect(newPairs(heads(['US strikes deal with Japan', 'Trade war on Japan: US raises tariffs', 'Handelskrieg gegen Japan: USA erhöhen Zölle', 'World Cup: Japan attack on US goal', 'USA verhandeln mit Japan', 'US and Japan hold talks', 'Japan greift bei WM gegen USA an']), 1, 1)).toEqual([]);
  });
  it('leaves pairs of a listed war to that war', () => {
    expect(isCovered('ru', 'fi')).toBe(true);
    expect(isCovered('in', 'pk')).toBe(true);
    expect(isCovered('th', 'kh')).toBe(false);
  });
});

describe('UCDP events', () => {
  it('reads quoted fields with commas and line breaks', () => {
    expect(parseCsv('id,a,b\r\n1,"x, ""y""\nz",2\r\n', ['id', 'a'])).toEqual([{ id: '1', a: 'x, "y"\nz' }]);
    expect(() => parseCsv('id\n1\n', ['best'])).toThrow('best');
  });
  it('strips former country names', () => {
    const head = 'id,type_of_violence,side_a,side_b,country,latitude,longitude,where_prec,where_coordinates,date_end,best';
    const [e] = eventsOf(`${head}\n5,1,Government of Myanmar (Burma),AA,Myanmar (Burma),20.1,92.9,1,Sittwe town,2026-11-03 00:00:00.000,4\n`);
    expect([e.country, conflictOf(e)]).toEqual(['Myanmar', 'myanmar']);
  });
  it('assigns events to conflicts', () => {
    const gov = (c: string) => `Government of ${c}`;
    expect(conflictOf(ev({}))).toBe('sudan');
    expect(conflictOf(ev({ a: gov('Israel'), b: 'Hezbollah', country: 'Israel' }))).toBe('libanon');
    expect(conflictOf(ev({ a: gov('Israel'), b: 'Hamas', country: 'Israel' }))).toBe('gaza');
    expect(conflictOf(ev({ a: gov('Iran'), b: gov('United States of America'), country: 'Kuwait' }))).toBe('iran');
    expect(conflictOf(ev({ a: gov('Iran'), b: `${gov('Israel')}, ${gov('United States of America')}`, country: 'Oman' }))).toBe('iran');
    expect(conflictOf(ev({ a: gov('Yemen (North Yemen)'), b: 'Forces of the Presidential Leadership Council', country: 'Saudi Arabia' }))).toBe('jemen');
    expect(conflictOf(ev({ type: 2, a: 'XXX100', b: 'XXX100', country: 'Colombia' }))).toBe(null);
    expect(conflictOf(ev({ a: gov('Russia (Soviet Union)'), b: gov('Ukraine'), country: 'Russia' }))).toBe('ukraine');
    expect(conflictOf(ev({ a: gov('Thailand'), b: gov('Cambodia (Kampuchea)'), country: 'Thailand' }))).toBe('auto-kh-th');
    // Fighting between gangs is no war with a state.
    expect(conflictOf(ev({ type: 2, a: 'Cartel A', b: 'Cartel B', country: 'Mexico' }))).toBe(null);
  });
});

describe('the published list', () => {
  const build = (o: object) => buildList({ ucdp: null, headlines: [], prev: null, now, ...o }).out;
  const ids = (d: any) => d.list.map((c: any) => c.id);
  const ucdp = { months: ['2026-10', '2026-11'], events: [ev({}), ev({ a: 'Government of Thailand', b: 'Government of Cambodia (Kampuchea)', country: 'Thailand', n: 30, lat: 14, lon: 103 })] };
  it('shows what the data support and names unknown conflicts itself', () => {
    const d = build({ ucdp });
    expect(ids(d)).toEqual(['sudan', 'auto-kh-th']);
    expect(d.list[0].months).toEqual([0, 150]);
    expect(joinConflicts(d).map((c) => c.name)).toEqual(['Bürgerkrieg im Sudan', 'Kambodscha und Thailand']);
  });
  const cuba = heads(['US strikes Cuba', 'USA greifen Kuba an', 'Explosionen in Havanna nach US-Angriff']);
  it('adds a conflict from the news alone, marks it as new and keeps it for five months', () => {
    const first = build({ ucdp, headlines: cuba });
    expect(first.list.find((c: any) => c.id === 'kuba').fresh).toBe('2026-12-29');
    const later = (days: number) => ids(buildList({ ucdp: { months: [], events: [] }, headlines: [], prev: first, now: now + days * DAY }).out);
    expect(later(149)).toContain('kuba');
    expect(later(151)).not.toContain('kuba');
  });
  it('adds an unlisted pair of states from headlines', () => {
    const d = build({ ucdp, headlines: heads(['US strikes Venezuela', 'USA greifen Venezuela an', 'Luftangriff der USA auf Venezuela', 'US airstrike hits Venezuelan port', 'US strikes on Caracas', 'Militärschlag der USA gegen Venezuela']) });
    expect(d.list.find((c: any) => c.id === 'auto-us-ve')).toMatchObject({ name: 'USA und Venezuela', kind: 'inter', geo: ['840', '862'] });
  });
  it('keeps the last figures when UCDP does not answer', () => {
    const d = build({ prev: build({ ucdp }) });
    expect(d.list.find((c: any) => c.id === 'sudan').deaths).toBe(150);
  });
});

describe('maps of control', () => {
  const lua = `return { marks = {
    { lat = "15.5", long = "32.56", mark = "Location dot red.svg", marksize = "35", label = "[[Khartoum#x|Khartoum]]", position = "left" },
    -- { lat = "1", long = "1", mark = "Location dot red.svg", label = "old" },
    { lat = "13.6", long = "25.3", mark = "Location dot blue.svg", marksize = "20", label = "[[El Fasher]]" },
    { lat = "11", long = "29.7", mark = "80x80-red-blue-anim.gif", marksize = "20", label = "Kadugli" },
    { lat = "11.6", long = "27.2", mark = "Gota03.svg", marksize = "8", label = "oilfield" } } }`;
  const towns = townsOf(lua, [{ name: 'a', colors: ['red'] }, { name: 'b', colors: ['blue'] }]);
  it('reads towns and who holds them', () => {
    expect(towns.map((t: any) => [t.label, t.party])).toEqual([['Khartoum', 0], ['El Fasher', 1], ['Kadugli', -1]]);
  });
  it('shades only the surroundings of towns', () => {
    const rows = areasOf(towns, 70);
    expect(rows.length).toBeGreaterThan(10);
    expect(rows.every(([y]: number[]) => y > 10 && y < 16.3)).toBe(true);
  });
  it('reads the larger wars from the Wikipedia list', () => {
    const t = "id=\"conflicts10000\"\n|-\n| 2006\n|\n* [[Mexican drug war]]\n| x\n| {{Tree list}}\n* ''{{flag|Mexico}}''\n|-\n id=\"conflicts100\"";
    expect(wikiWars(t)).toEqual([{ name: 'Mexican drug war', countries: ['Mexico'] }]);
  });
});
