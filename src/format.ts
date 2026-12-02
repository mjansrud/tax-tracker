// toLocaleString med valg lager en ny formaterer hver gang (tregt på mobil når panelet har hundrevis av tall), så de gjenbrukes
const NF = new Map<number, Intl.NumberFormat>();
const nf = (x: number, d = 1) => (NF.get(d) ?? NF.set(d, new Intl.NumberFormat('nb-NO', { minimumFractionDigits: d, maximumFractionDigits: d })).get(d)!).format(x);
/** Kroner til lesbar tekst: «257,2 mrd», «785 mill», «12 300 kr». */
export function fmtKr(kr: number): string {
  const a = Math.abs(kr);
  if (a >= 1e9) return nf(kr / 1e9, a >= 1e11 ? 0 : 1) + ' mrd';
  if (a >= 1e6) return nf(kr / 1e6, a >= 1e7 ? 0 : 1) + ' mill';
  return Math.round(kr).toLocaleString('nb-NO') + ' kr';
}
export const pct = (x: number) => (x < 0.001 ? '<0,1' : nf(x * 100, x < 0.1 ? 1 : 0)) + ' %';
export const kr = (x: number) => Math.round(x).toLocaleString('nb-NO') + ' kr';
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
