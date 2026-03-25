/**
 * RoundHelper — mirrors DblbPos.Shared.Utilities.RoundHelper (C#)
 *
 * Key difference from Math.round():
 *   Math.round(16.89 * 10) / 10 → 16.9  (standard JS rounding — rounds 0.5 up)
 *   roundToZero(16.89, 1)       → 16.8  (truncates toward zero — matches C# MidpointRounding.ToZero)
 *
 * Use roundToZero() for quantity / stock fields (batch TotalQuantity, Available Stock).
 * Use roundStandard() for amounts where normal banker's rounding is acceptable.
 */

/**
 * Round toward zero (truncate) — equivalent to C# Math.Round(value, digits, MidpointRounding.ToZero)
 */
export function roundToZero(value: number, digits: number = 0): number {
  if (!isFinite(value)) return value;
  const factor = Math.pow(10, digits);
  return Math.trunc(value * factor) / factor;
}
