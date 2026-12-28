"use client";

import { useState } from "react";
import { FIELD_LABELS, isWhole, numberProblem, typedNumber } from "@/lib/rules";
import type { FixField } from "@/lib/types";
import { Field } from "./parts";

/**
 * A box that only takes a number. It stays a text input on purpose: the browser's own number
 * input adds side buttons and changes its value when someone scrolls over it.
 * `needed` asks for a number once someone has left the box empty.
 */
export function NumberField({ field, value, onChange, disabled, needed = false }: { field: FixField; value: string; onChange: (value: string) => void; disabled?: boolean; needed?: boolean }) {
  const [refused, setRefused] = useState(false);
  const [left, setLeft] = useState(false);
  const type = (raw: string) => {
    const next = typedNumber(field, raw);
    setRefused(next === null);
    if (next !== null) onChange(next);
  };
  const leave = () => {
    setLeft(true);
    setRefused(false);
    // "11." and ".5" are numbers someone stopped typing.
    const whole = value.replace(/\.$/, "").replace(/^\./, "0.");
    if (whole !== value) onChange(whole);
  };
  const unfinished = value.endsWith(".") || value.startsWith(".");
  const error = refused
    ? isWhole(field)
      ? "Whole numbers only, like 36."
      : "Numbers only, like 11.99."
    : unfinished
      ? undefined
      : !value && needed && left
        ? `Add the ${isWhole(field) ? `number of ${field}` : field === "apr" ? "yearly rate" : "later rate"}.`
        : numberProblem(field, value);
  return (
    <Field label={FIELD_LABELS[field]} error={error}>
      {(p) => <input {...p} className="cp-input" type="text" inputMode={isWhole(field) ? "numeric" : "decimal"} autoComplete="off" disabled={disabled} value={value} onChange={(e) => type(e.target.value)} onBlur={leave} />}
    </Field>
  );
}
