export const SPEND_PER_POINT = 10;

export function calcLoyaltyPoints(totalSpent: number): number {
  return Math.floor(totalSpent / SPEND_PER_POINT);
}

export function toDate(v: string | number[] | null | undefined): Date | null {
  if (!v) return null;
  if (Array.isArray(v)) {
    const [y, m, d, h = 0, mi = 0, s = 0] = v;
    return new Date(y, m - 1, d, h, mi, s);
  }
  return new Date(v);
}
