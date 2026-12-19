import { sourceById } from '../sources';

/** Outlet colour mark. Small sizes are a plain dot; larger ones carry the outlet's initials. */
export function Badge({ sourceId, size = 20 }: { sourceId: string; size?: number }) {
  const s = sourceById(sourceId);
  if (!s) return null;
  if (size < 22) return <span class="badge dot" style={{ background: s.color, width: '8px', height: '8px' }} aria-hidden="true" />;
  return (
    <span class="badge" style={{ background: s.color, width: `${size}px`, height: `${size}px`, fontSize: `${Math.round(size * (s.badge.length > 2 ? 0.34 : 0.46))}px` }} aria-hidden="true">
      {s.badge}
    </span>
  );
}
