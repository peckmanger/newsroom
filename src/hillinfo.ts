/** Measurements of the four hills of the Vierschanzentournee (skisprungschanzen.com, read in December 2026). */
export interface Hill {
  id: string; name: string; place: string; k: number; hs: number; record: string; recordBy: string;
  /** Inrun: length, steep angle; take-off: length, angle, height above the slope; landing angle at the K point; tower height. */
  inrun: number; gamma: number; table: number; alpha: number; lift: number; beta: number; tower: number;
  style: 'pylons' | 'wing' | 'column' | 'slope';
  about: string;
}
export const HILLS: Hill[] = [
  { id: 'oberstdorf', name: 'Schattenbergschanze', place: 'Oberstdorf', k: 120, hs: 137, record: '143,5 m', recordBy: 'Sigurd Pettersen, 2003', inrun: 99, gamma: 35, table: 6.5, alpha: 11, lift: 3.38, beta: 35.5, tower: 44, style: 'pylons', about: 'Der Anlauf steht frei auf Stützen, der Turm ragt 44 Meter auf.' },
  { id: 'garmisch', name: 'Große Olympiaschanze', place: 'Garmisch-Partenkirchen', k: 125, hs: 142, record: '144,0 m', recordBy: '2021', inrun: 96, gamma: 35, table: 6.9, alpha: 11, lift: 3.2, beta: 34.7, tower: 60.4, style: 'wing', about: 'Der Anlauf schwingt sich wie ein Flügel nach oben und ragt am Ende frei in die Luft.' },
  { id: 'innsbruck', name: 'Bergiselschanze', place: 'Innsbruck', k: 120, hs: 128, record: '138,0 m', recordBy: 'Michael Hayböck, 2015', inrun: 90.7, gamma: 35, table: 6.5, alpha: 10.75, lift: 3.08, beta: 34.5, tower: 50, style: 'column', about: 'Zaha Hadid entwarf den Betonturm mit dem Café im Kopf. Der Auslauf steigt zum Kessel wieder an.' },
  { id: 'bischofshofen', name: 'Paul-Außerleitner-Schanze', place: 'Bischofshofen', k: 125, hs: 142, record: '145,0 m', recordBy: 'Dawid Kubacki, 2019', inrun: 118.5, gamma: 27, table: 6.5, alpha: 11, lift: 4.5, beta: 35.8, tower: 0, style: 'slope', about: 'Kein Turm: Der Anlauf liegt auf dem Hang, mit 118,5 Metern ist er der längste der Tournee.' }
];
export const hillById = (id: string) => HILLS.find((h) => h.id === id);
