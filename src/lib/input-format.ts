/**
 * Türkiye telefon numarası biçimleyici:
 * - Yalnızca rakam kabul eder, en fazla 11 rakam (0XXX XXX XX XX -> 14 karakter).
 * - +90 / 90 ile yapıştırılırsa 0'a çevirir; 0 ile başlamıyorsa başına otomatik 0 koyar.
 */
export function formatPhoneTR(raw: string): string {
  let digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("90") && digits.length > 10) {
    digits = "0" + digits.slice(2);
  } else if (!digits.startsWith("0")) {
    digits = "0" + digits;
  }
  digits = digits.slice(0, 11);

  const p1 = digits.slice(0, 4);
  const p2 = digits.slice(4, 7);
  const p3 = digits.slice(7, 9);
  const p4 = digits.slice(9, 11);
  return [p1, p2, p3, p4].filter(Boolean).join(" ");
}

/**
 * T.C. Kimlik Numarası biçimleyici:
 * - Yalnızca rakam kabul eder, en fazla 11 karakter.
 */
export function formatTcKimlik(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, 11);
}
