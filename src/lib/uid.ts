let seq = 0;

/**
 * Génère un identifiant HTML déterministe à chaque build (reproductibilité byte-à-byte).
 */
export function nextUid(prefix: string): string {
  seq += 1;
  return `${prefix}-${seq}`;
}
