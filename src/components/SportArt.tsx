import alpine from '../assets/sport/alpine.svg';
import basketball from '../assets/sport/basketball.svg';
import biathlon from '../assets/sport/biathlon.svg';
import crosscountry from '../assets/sport/crosscountry.svg';
import football from '../assets/sport/football.svg';
import handball from '../assets/sport/handball.svg';
import hockey from '../assets/sport/hockey.svg';
import type { SportId } from '../sports';

/** Drawn scene per sport, the colour of its sky at the top, and the dark tone that carries the title. */
export const ART: Partial<Record<SportId, { src: string; top: string; shade: string }>> = {
  football: { src: football, top: '#6fb39a', shade: '10 62 40' },
  basketball: { src: basketball, top: '#d9714a', shade: '104 38 20' },
  hockey: { src: hockey, top: '#6f62bd', shade: '38 34 98' },
  alpine: { src: alpine, top: '#6fb0d8', shade: '10 66 112' },
  biathlon: { src: biathlon, top: '#7f9ddb', shade: '24 50 112' },
  crosscountry: { src: crosscountry, top: '#7fb9bd', shade: '8 66 62' },
  handball: { src: handball, top: '#5ea5d3', shade: '12 58 104' }
};

/** Ski jumping shows the 3D hill instead of a drawing; this is the start of its sky. */
export const artTop = (id?: SportId) => (id === 'jumping' ? '#4f8abf' : id && ART[id]?.top);

export function SportArt({ id }: { id: SportId }) {
  const art = ART[id];
  if (!art) return null;
  return <div class={`sp-hero-art art-${id}`} style={{ '--shade': art.shade } as any}><img src={art.src} alt="" /></div>;
}
