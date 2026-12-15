"use client";

import React, { useRef, useState } from "react";
import { formatMoneyInputTR, formatMoneyTR, parseMoneyTR } from "@/lib/input-format";

type NativeInputProps = Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "value" | "defaultValue" | "onChange" | "type"
>;

export interface MoneyInputProps extends NativeInputProps {
  /**
   * - string: tam kontrollü biçimli metin (örn. "48.000,5")
   * - number: sayısal değer; bileşen yazım sırasındaki metni (örn. "48.000,") kendisi tutar
   */
  value: string | number;
  /** Her tuşta biçimli metin ve sayısal karşılığı ile çağrılır. */
  onValueChange: (formatted: string, amount: number) => void;
}

/** Biçimli metinde "anlamlı" karakter: rakam veya virgül (noktalar otomatik eklenir). */
function isSignificant(ch: string): boolean {
  return (ch >= "0" && ch <= "9") || ch === ",";
}

function caretAfterSignificant(formatted: string, significantCount: number): number {
  if (significantCount <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < formatted.length; i++) {
    if (isSignificant(formatted[i])) {
      seen += 1;
      if (seen >= significantCount) return i + 1;
    }
  }
  return formatted.length;
}

/**
 * Canlı Türk Lirası tutar girişi:
 * yazarken `48000` -> `48.000`, virgül `,` ile en fazla 2 kuruş hanesi.
 */
export function MoneyInput({
  value,
  onValueChange,
  onBlur,
  inputMode,
  autoComplete,
  ...rest
}: MoneyInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const isNumeric = typeof value === "number";

  // Numeric mode: keep the in-progress text locally, resync when the parent value changes externally.
  const [draft, setDraft] = useState<string>(() =>
    typeof value === "number" ? formatMoneyTR(value) : ""
  );
  const [prevNumeric, setPrevNumeric] = useState<number | null>(
    typeof value === "number" ? value : null
  );
  if (typeof value === "number" && value !== prevNumeric) {
    setPrevNumeric(value);
    if (parseMoneyTR(draft) !== value) {
      setDraft(formatMoneyTR(value));
    }
  }

  const display = isNumeric ? draft : value;

  const emit = (formatted: string) => {
    const amount = parseMoneyTR(formatted);
    if (isNumeric) {
      setDraft(formatted);
      setPrevNumeric(amount);
    }
    onValueChange(formatted, amount);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const el = e.target;
    const raw = el.value;
    const caret = el.selectionStart ?? raw.length;
    let significantBefore = 0;
    for (let i = 0; i < caret && i < raw.length; i++) {
      if (isSignificant(raw[i])) significantBefore += 1;
    }

    const formatted = formatMoneyInputTR(raw);
    emit(formatted);

    const nextCaret = caretAfterSignificant(formatted, significantBefore);
    requestAnimationFrame(() => {
      const node = inputRef.current;
      if (node && document.activeElement === node) {
        try {
          node.setSelectionRange(nextCaret, nextCaret);
        } catch {
          // Some input types do not support selection; ignore.
        }
      }
    });
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    // "48.000," -> "48.000" ; "0," -> ""
    const current = isNumeric ? draft : value;
    if (current.endsWith(",")) {
      const trimmed = current.slice(0, -1);
      emit(trimmed === "0" ? "" : trimmed);
    }
    onBlur?.(e);
  };

  return (
    <input
      {...rest}
      ref={inputRef}
      type="text"
      inputMode={inputMode ?? "decimal"}
      autoComplete={autoComplete ?? "off"}
      value={display}
      onChange={handleChange}
      onBlur={handleBlur}
    />
  );
}

export default MoneyInput;
