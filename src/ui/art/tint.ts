// Cuentas con colores sueltos (0xRRGGBB): mezclar, aclarar tirando a su tono cálido y oscurecer.

export function mixColor(a: number, b: number, t: number): number {
  const ch = (sh: number) => Math.round(((a >> sh) & 255) * (1 - t) + ((b >> sh) & 255) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}
/** Versión «caliente» de un color: el rojo tira a amarillo, el azul a cian, el morado a rosa… Con blanco a secas quedaba lavado. */
export function lightOf(c: number): number {
  const [r, g, b] = [(c >> 16) & 255, (c >> 8) & 255, c & 255];
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d < 56) return mixColor(c, 0xffffff, 0.5);
  const h = 60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4);
  const hot = h < 38 ? 0xffd840 : h < 68 ? 0xfff48a : h < 165 ? 0xd2ff62 : h < 245 ? 0x86f2ff : h < 300 ? 0xe8b0ff : h < 345 ? 0xffb8ec : 0xffc04a;
  return mixColor(c, hot, 0.72);
}
export const darkOf = (c: number) => mixColor(c, 0x000000, 0.35);
export const rgba = (c: number, a = 1) => `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;
