/** Seat distribution by Sainte-Laguë/Schepers (highest averages with divisors 0.5, 1.5, 2.5 …). */
export function sainteLague(votes: Record<string, number>, seats: number): Record<string, number> {
  const out: Record<string, number> = Object.fromEntries(Object.keys(votes).map((k) => [k, 0]));
  for (let i = 0; i < seats; i++) {
    let best = '';
    let bestQ = -1;
    for (const [k, v] of Object.entries(votes)) {
      const q = v / (out[k] + 0.5);
      if (q > bestQ) { bestQ = q; best = k; }
    }
    if (!best) break;
    out[best]++;
  }
  return out;
}

/** Parties that pass the threshold (default 5 %), "Sonstige" never counts. */
export function eligible(results: { party: string; value: number }[], threshold = 5): Record<string, number> {
  return Object.fromEntries(results.filter((r) => r.party !== 'Sonstige' && r.value >= threshold).map((r) => [r.party, r.value]));
}
