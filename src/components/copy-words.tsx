"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { useApp } from "./app-state";

export function CopyWords({ words, main }: { words: string; main?: boolean }) {
  const { say } = useApp();
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setDone(false), 2500);
    return () => clearTimeout(t);
  }, [done]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(words);
      setDone(true);
    } catch {
      say("Your browser didn’t let us copy. Select the words and copy them yourself.");
    }
  };
  const Icon = done ? Check : Copy;
  return (
    <button type="button" className={`cp-btn${main ? " cp-btn-main" : ""}`} onClick={() => void copy()}>
      <Icon className="cp-i" aria-hidden />
      <span aria-live="polite">{done ? "Copied" : "Copy the words"}</span>
    </button>
  );
}
