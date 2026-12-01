"use client";

import React, { useMemo, useState } from "react";
import { cn } from "@/lib/utils";

const ARABIC_DIGITS_MAP: Record<string, string> = {
  "٠": "0",
  "١": "1",
  "٢": "2",
  "٣": "3",
  "٤": "4",
  "٥": "5",
  "٦": "6",
  "٧": "7",
  "٨": "8",
  "٩": "9",
  "۰": "0",
  "۱": "1",
  "۲": "2",
  "۳": "3",
  "۴": "4",
  "۵": "5",
  "۶": "6",
  "۷": "7",
  "۸": "8",
  "۹": "9",
};

export function normalizeArabicDigits(raw: string): string {
  let out = "";
  for (const ch of raw) {
    if (ch in ARABIC_DIGITS_MAP) {
      out += ARABIC_DIGITS_MAP[ch];
    } else if (ch === "٫") {
      out += ".";
    } else {
      out += ch;
    }
  }
  return out;
}

export function sanitizeNumericDraft(
  raw: string,
  options: { allowDecimal: boolean; allowNegative: boolean }
): string {
  const normalized = normalizeArabicDigits(raw).replace(/,/g, "").trim();
  if (normalized === "") return "";

  let result = "";
  let hasDecimal = false;

  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    if (ch >= "0" && ch <= "9") {
      result += ch;
    } else if (ch === "." && options.allowDecimal && !hasDecimal) {
      hasDecimal = true;
      result += ch;
    } else if (ch === "-" && options.allowNegative && i === 0 && !result.includes("-")) {
      result += ch;
    }
  }

  // Replace redundant leading zero when user types a digit (e.g. "05" -> "5"), preserving "0." for decimals
  if (result.startsWith("-")) {
    const body = result.slice(1).replace(/^0+(?=\d)/, "");
    return `-${body}`;
  }

  return result.replace(/^0+(?=\d)/, "");
}

function clampNumericValue(num: number, min?: number, max?: number): number {
  let next = num;
  if (min !== undefined && next < min) {
    next = min;
  }
  if (max !== undefined && next > max) {
    next = max;
  }
  return next;
}

export interface NumericInputProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    "type" | "value" | "defaultValue" | "onChange" | "min" | "max" | "step"
  > {
  value: number | string;
  onValueChange?: (value: number) => void;
  onTextChange?: (value: string) => void;
  min?: number;
  max?: number;
  step?: number | string;
  /** Value restored on blur/empty when allowEmpty is false (defaults to min > 0 ? min : 0). */
  fallbackValue?: number;
  /** Preserve "" instead of snapping to fallbackValue on blur. */
  allowEmpty?: boolean;
}

export function NumericInput({
  value,
  onValueChange,
  onTextChange,
  min,
  max,
  step,
  fallbackValue,
  allowEmpty = false,
  placeholder,
  className,
  onFocus,
  onBlur,
  ...rest
}: NumericInputProps) {
  const [isFocused, setIsFocused] = useState(false);
  const [draft, setDraft] = useState("");

  const allowDecimal = useMemo(() => {
    if (step === "any") return true;
    if (step === undefined) return false;
    const numericStep = Number(step);
    return Number.isFinite(numericStep) && !Number.isInteger(numericStep);
  }, [step]);

  const allowNegative = min === undefined || min < 0;
  const resolvedFallback =
    fallbackValue !== undefined
      ? fallbackValue
      : min !== undefined && min > 0
        ? min
        : 0;

  const externalDisplay =
    value === "" || value === null || value === undefined ? "" : String(value);

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    setIsFocused(true);
    setDraft(externalDisplay);
    if (externalDisplay === "0") {
      const target = e.currentTarget;
      window.requestAnimationFrame(() => {
        if (document.activeElement === target) {
          target.select();
        }
      });
    }
    onFocus?.(e);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextDraft = sanitizeNumericDraft(e.target.value, {
      allowDecimal,
      allowNegative,
    });
    setDraft(nextDraft);

    if (nextDraft === "" || nextDraft === "." || nextDraft === "-") {
      if (allowEmpty) {
        onTextChange?.("");
      } else {
        onTextChange?.(String(resolvedFallback));
        onValueChange?.(resolvedFallback);
      }
      return;
    }

    const parsed = Number(nextDraft);
    if (!Number.isFinite(parsed)) {
      return;
    }

    const clamped = clampNumericValue(parsed, min, max);
    onValueChange?.(clamped);
    onTextChange?.(
      max !== undefined && parsed > max ? String(clamped) : nextDraft
    );
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    setIsFocused(false);
    const cleaned = draft.trim();

    if (cleaned === "" || cleaned === "." || cleaned === "-") {
      if (allowEmpty) {
        setDraft("");
        onTextChange?.("");
      } else {
        const fallbackStr = String(resolvedFallback);
        setDraft(fallbackStr);
        onValueChange?.(resolvedFallback);
        onTextChange?.(fallbackStr);
      }
      onBlur?.(e);
      return;
    }

    const parsed = Number(cleaned);
    if (!Number.isFinite(parsed)) {
      if (allowEmpty) {
        setDraft("");
        onTextChange?.("");
      } else {
        const fallbackStr = String(resolvedFallback);
        setDraft(fallbackStr);
        onValueChange?.(resolvedFallback);
        onTextChange?.(fallbackStr);
      }
      onBlur?.(e);
      return;
    }

    const finalValue = clampNumericValue(parsed, min, max);
    const finalText = String(finalValue);
    setDraft(finalText);
    onValueChange?.(finalValue);
    onTextChange?.(finalText);
    onBlur?.(e);
  };

  return (
    <input
      {...rest}
      type="text"
      inputMode={allowDecimal ? "decimal" : "numeric"}
      dir="ltr"
      value={isFocused ? draft : externalDisplay}
      placeholder={placeholder ?? String(resolvedFallback)}
      onFocus={handleFocus}
      onChange={handleChange}
      onBlur={handleBlur}
      className={cn("tabular-nums text-right", className)}
    />
  );
}
