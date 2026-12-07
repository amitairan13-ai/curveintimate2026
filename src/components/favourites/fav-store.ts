"use client";

import { useSyncExternalStore } from "react";

/** Favourites live on the device (no sign-in needed) and are also recorded on the server for the team. */
export type Fav = { productId: string; slug: string; name: string; image: string | null; price: number; addedAt: number };

const KEY = "ci_favs_v1";
const VID = "ci_vid";
const LEAD = "ci_fav_lead"; // "given" | "dismissed"
const MAX = 100;
const EMPTY: Fav[] = [];
let cache: Fav[] | null = null;
const listeners = new Set<() => void>();

function isFav(x: unknown): x is Fav {
  const f = x as Record<string, unknown>;
  return !!f && typeof f.productId === "string" && /^[0-9a-f-]{36}$/i.test(f.productId) && typeof f.slug === "string";
}

function read(): Fav[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    cache = Array.isArray(raw) ? raw.filter(isFav).slice(0, MAX).map((f) => ({ ...f, name: String(f.name ?? ""), price: Number(f.price) || 0, image: typeof f.image === "string" ? f.image : null, addedAt: Number(f.addedAt) || 0 })) : [];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: Fav[]) {
  cache = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage full / private mode: keep in memory */ }
  listeners.forEach((l) => l());
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => { if (e.key === KEY) { cache = null; listeners.forEach((l) => l()); } });
}

const sub = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };

export function useFavourites(): Fav[] {
  return useSyncExternalStore(sub, read, () => EMPTY);
}

export function useIsFavourite(productId: string): boolean {
  return useFavourites().some((f) => f.productId === productId);
}

/** Random id for this browser, so the team can tell repeat interest from new interest. */
export function visitorId(): string {
  try {
    let v = localStorage.getItem(VID);
    if (!v || !/^[A-Za-z0-9_-]{8,64}$/.test(v)) {
      v = (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9_-]/g, "");
      localStorage.setItem(VID, v);
    }
    return v;
  } catch {
    return "anon-nostorage";
  }
}

export const leadState = {
  get: (): string | null => { try { return localStorage.getItem(LEAD); } catch { return "dismissed"; } },
  set: (v: "given" | "dismissed") => { try { localStorage.setItem(LEAD, v); } catch { /* ignore */ } },
};

export const favourites = {
  add(f: Omit<Fav, "addedAt">) {
    const list = read().filter((x) => x.productId !== f.productId);
    write([{ ...f, addedAt: Date.now() }, ...list].slice(0, MAX));
  },
  remove(productId: string) {
    write(read().filter((x) => x.productId !== productId));
  },
};
