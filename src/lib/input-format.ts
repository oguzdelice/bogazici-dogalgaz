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

const MONEY_MAX_INT_DIGITS = 13;

function groupThousandsTR(intDigits: string): string {
  return intDigits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/**
 * Canlı Türk Lirası tutar biçimleyici (yazarken kullanılır):
 * - Binlik ayırıcı nokta: "48000" -> "48.000", "1250000" -> "1.250.000"
 * - Ondalık ayırıcı virgül, en fazla 2 kuruş hanesi: "48000,5" -> "48.000,5"
 * - Kullanıcının yazdığı noktalar binlik ayırıcı kabul edilip yeniden hesaplanır.
 * - Rakam, nokta ve virgül dışındaki karakterler atılır; baştaki gereksiz sıfırlar silinir.
 */
export function formatMoneyInputTR(raw: string): string {
  if (!raw) return "";
  const cleaned = String(raw).replace(/[^\d,]/g, "");
  if (!cleaned) return "";

  const commaIdx = cleaned.indexOf(",");
  const hasComma = commaIdx !== -1;
  const intRaw = hasComma ? cleaned.slice(0, commaIdx) : cleaned;
  const decRaw = hasComma ? cleaned.slice(commaIdx + 1).replace(/,/g, "") : "";

  let intDigits = intRaw.replace(/^0+(?=\d)/, "").slice(0, MONEY_MAX_INT_DIGITS);
  if (!intDigits && hasComma) intDigits = "0";

  const grouped = groupThousandsTR(intDigits);
  if (!hasComma) return grouped;
  return `${grouped},${decRaw.slice(0, 2)}`;
}

/**
 * Türkçe biçimli tutarı sayıya çevirir: "48.000" -> 48000, "48.000,50" -> 48000.5,
 * "1.250.000" -> 1250000, "48,5" -> 48.5. Geçersiz / boş girişte 0 döner.
 */
export function parseMoneyTR(value: string | number | null | undefined): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (!value) return 0;
  const cleaned = String(value)
    .replace(/[₺\s]|TL/gi, "")
    .replace(/\./g, "")
    .replace(",", ".")
    .replace(/[^\d.-]/g, "");
  if (!cleaned) return 0;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Sayısal tutarı input başlangıç değeri olarak Türkçe biçime çevirir:
 * 48000 -> "48.000", 48000.5 -> "48.000,50", 0 / geçersiz -> "".
 */
export function formatMoneyTR(amount: number | null | undefined): string {
  const n = Number(amount);
  if (!Number.isFinite(n) || n <= 0) return "";
  const rounded = Math.round(n * 100) / 100;
  const intPart = Math.trunc(rounded);
  const kurus = Math.round((rounded - intPart) * 100);
  const grouped = groupThousandsTR(String(intPart));
  return kurus > 0 ? `${grouped},${String(kurus).padStart(2, "0")}` : grouped;
}
