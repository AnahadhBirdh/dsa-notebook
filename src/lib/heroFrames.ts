// The home page's running loop (src/components/home/HeroPages.tsx): what the factor loop sees for
// each i shown, computed with n % i (never typed), so the picture always matches the notes' N.

/** How many cells the picture draws before "… N". */
export const HERO_CELLS = 12;

export interface FactorFrame {
  i: number;
  factor: boolean;
  count: number;
}

/** One frame per i shown (1…12), then i = N. */
export function factorFrames(n: number): FactorFrame[] {
  const out: FactorFrame[] = [];
  let count = 0;
  const visit = (i: number) => {
    const factor = n % i === 0;
    if (factor) count++;
    out.push({ i, factor, count });
  };
  for (let i = 1; i <= Math.min(HERO_CELLS, n); i++) visit(i);
  if (n > HERO_CELLS) visit(n);
  return out;
}
