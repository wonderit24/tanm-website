/** Formats a Prisma Decimal / number / null as a fixed 2-decimal string. */
export function money(value: { toFixed?: (n: number) => string } | number | string | null | undefined): string {
  if (value === null || value === undefined) return '0.00';
  if (typeof value === 'number') return value.toFixed(2);
  if (typeof value === 'string') return Number(value).toFixed(2);
  return value.toFixed ? value.toFixed(2) : String(value);
}
