const base = { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': true } as const;

export const IconFeed = () => <svg {...base}><path d="M4 6h16M4 12h16M4 18h10" /></svg>;
export const IconBolt = () => <svg {...base}><path d="M13 3L5 14h6l-1 7 8-11h-6z" /></svg>;
export const IconBookmark = ({ filled }: { filled?: boolean }) => <svg {...base} fill={filled ? 'currentColor' : 'none'}><path d="M6 4h12v17l-6-4-6 4z" /></svg>;
export const IconSettings = () => <svg {...base}><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></svg>;
export const IconRefresh = () => <svg {...base}><path d="M19.5 14.7a8 8 0 1 1-1.84-8.36L20 8.7" /><path d="M20 4v4.7h-4.7" /></svg>;
export const IconBack = () => <svg {...base}><path d="M15 5l-7 7 7 7" /></svg>;
export const IconShare = () => <svg {...base}><path d="M12 3v13M7 8l5-5 5 5" /><path d="M5 13v7h14v-7" /></svg>;
export const IconExternal = () => <svg {...base} width={18} height={18}><path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6" /></svg>;
export const IconStar = () => <svg {...base}><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" /></svg>;
export const IconTrophy = () => <svg {...base}><path d="M7 3.5h10V9a5 5 0 0 1-10 0zM7 5.5H3.5c0 2.8 1.3 4.5 3.7 4.9M17 5.5h3.5c0 2.8-1.3 4.5-3.7 4.9M12 14v6.5M7.5 20.5h9" /></svg>;
export const IconSearch = () => <svg {...base}><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>;
export const IconGlobe = () => <svg {...base}><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.5 2.6 3.6 5.4 3.6 8.5s-1.1 5.9-3.6 8.5c-2.5-2.6-3.6-5.4-3.6-8.5s1.1-5.9 3.6-8.5z" /></svg>;
export const IconClose = () => <svg {...base}><path d="M6 6l12 12M18 6L6 18" /></svg>;
export const IconPin = () => <svg {...base}><path d="M12 21c4.5-5 6.5-8.3 6.5-11.2a6.5 6.5 0 0 0-13 0C5.5 12.7 7.5 16 12 21z" /><circle cx="12" cy="9.8" r="2.3" /></svg>;
export const IconBars = () => <svg {...base}><path d="M5 20v-7M12 20V5M19 20v-10" /></svg>;
export const IconSun = () => <svg {...base}><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4" /></svg>;
export const IconTrain = () => <svg {...base}><rect x="6" y="3.5" width="12" height="13" rx="3" /><path d="M6 10.5h12M8 20.5l2-4M16 20.5l-2-4" /></svg>;
