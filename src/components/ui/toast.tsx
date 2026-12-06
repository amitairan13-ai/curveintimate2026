"use client";

import { useEffect, useState } from "react";

type Toast = { id: number; message: string; tone: "default" | "error" | "success" };
let nextId = 1;
const subs = new Set<(t: Toast) => void>();

export function toast(message: string, tone: Toast["tone"] = "default") {
  const t = { id: nextId++, message, tone };
  subs.forEach((s) => s(t));
}

export function Toaster() {
  const [items, setItems] = useState<Toast[]>([]);
  useEffect(() => {
    const on = (t: Toast) => {
      setItems((xs) => [...xs.slice(-2), t]);
      setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== t.id)), 3500);
    };
    subs.add(on);
    return () => void subs.delete(on);
  }, []);
  return (
    <div aria-live="polite" role="status" className="pointer-events-none fixed inset-x-0 bottom-4 z-[100] flex flex-col items-center gap-2 px-4">
      {items.map((t) => (
        <div key={t.id} className={`pointer-events-auto animate-fade-in rounded-[2px] px-5 py-3 text-sm shadow-lg ${t.tone === "error" ? "bg-danger text-white" : t.tone === "success" ? "bg-ink text-white" : "bg-ink text-white"}`}>
          {t.message}
        </div>
      ))}
    </div>
  );
}
