"use client";

import React, { useEffect, useRef, useState } from "react";
import { sanitizeNumericDraft } from "@/components/shared/NumericInput";
import { cn } from "@/lib/utils";

interface EditableTextFieldProps {
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
  multiline?: boolean;
  exporting?: boolean;
  className?: string;
  inputClassName?: string;
  ariaLabel: string;
}

export function EditableTextField({
  value,
  onChange,
  placeholder = "اضغط للكتابة...",
  multiline = false,
  exporting = false,
  className,
  inputClassName,
  ariaLabel,
}: EditableTextFieldProps) {
  const [editing, setEditing] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!editing) return;
    if (multiline) {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    } else {
      const el = inputRef.current;
      if (el) {
        el.focus();
        el.select();
      }
    }
  }, [editing, multiline]);

  if (editing && !exporting) {
    if (multiline) {
      return (
        <textarea
          ref={textareaRef}
          rows={2}
          value={value}
          aria-label={ariaLabel}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => setEditing(false)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setEditing(false);
            }
          }}
          className={cn(
            "w-full resize-none rounded border border-amber-400 bg-amber-50/70 px-1.5 py-0.5 text-inherit outline-none ring-2 ring-amber-400/20",
            inputClassName
          )}
        />
      );
    }

    return (
      <input
        ref={inputRef}
        type="text"
        value={value}
        aria-label={ariaLabel}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => setEditing(false)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === "Escape") {
            e.preventDefault();
            setEditing(false);
          }
        }}
        className={cn(
          "w-full min-w-[4rem] rounded border border-amber-400 bg-amber-50/70 px-1.5 py-0.5 text-inherit outline-none ring-2 ring-amber-400/20",
          inputClassName
        )}
      />
    );
  }

  const isEmpty = value.trim() === "";

  return (
    <span
      role="button"
      tabIndex={exporting ? -1 : 0}
      aria-label={ariaLabel}
      onClick={() => !exporting && setEditing(true)}
      onKeyDown={(e) => {
        if (!exporting && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          setEditing(true);
        }
      }}
      className={cn(
        "inline-block min-w-[1.5rem] rounded transition-colors",
        !exporting &&
          "cursor-text hover:bg-amber-50/80 hover:ring-1 hover:ring-amber-300/80 print:hover:bg-transparent print:hover:ring-0",
        isEmpty &&
          !exporting &&
          "italic text-slate-400 print:text-transparent",
        className
      )}
    >
      {isEmpty ? (exporting ? "\u00A0" : placeholder) : value}
    </span>
  );
}

interface EditableNumberFieldProps {
  value: number;
  displayValue: string;
  onChange: (nextValue: number) => void;
  exporting?: boolean;
  className?: string;
  inputClassName?: string;
  ariaLabel: string;
}

export function EditableNumberField({
  value,
  displayValue,
  onChange,
  exporting = false,
  className,
  inputClassName,
  ariaLabel,
}: EditableNumberFieldProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(value));
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  const commitDraft = () => {
    const sanitized = sanitizeNumericDraft(draft, {
      allowDecimal: true,
      allowNegative: false,
    });
    if (sanitized === "" || sanitized === ".") {
      onChange(0);
    } else {
      const parsed = Number(sanitized);
      if (Number.isFinite(parsed) && parsed >= 0) {
        onChange(parsed);
      }
    }
    setEditing(false);
  };

  if (editing && !exporting) {
    return (
      <input
        ref={inputRef}
        type="text"
        inputMode="decimal"
        dir="ltr"
        value={draft}
        placeholder="0"
        aria-label={ariaLabel}
        onChange={(e) =>
          setDraft(
            sanitizeNumericDraft(e.target.value, {
              allowDecimal: true,
              allowNegative: false,
            })
          )
        }
        onBlur={commitDraft}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commitDraft();
          } else if (e.key === "Escape") {
            setDraft(String(value));
            setEditing(false);
          }
        }}
        className={cn(
          "tabular-nums w-full min-w-[3.5rem] rounded border border-amber-400 bg-amber-50/70 px-1.5 py-0.5 text-center text-inherit outline-none ring-2 ring-amber-400/20",
          inputClassName
        )}
      />
    );
  }

  return (
    <span
      role="button"
      tabIndex={exporting ? -1 : 0}
      aria-label={ariaLabel}
      onClick={() => {
        if (!exporting) {
          setDraft(String(value));
          setEditing(true);
        }
      }}
      onKeyDown={(e) => {
        if (!exporting && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          setDraft(String(value));
          setEditing(true);
        }
      }}
      className={cn(
        "tabular-nums inline-block min-w-[2rem] rounded px-1 transition-colors",
        !exporting &&
          "cursor-text hover:bg-amber-50/80 hover:ring-1 hover:ring-amber-300/80 print:hover:bg-transparent print:hover:ring-0",
        className
      )}
    >
      {displayValue}
    </span>
  );
}
