"use client";

import { useSyncExternalStore } from "react";
import { EMPTY } from "./conditions.ts";
import type { Conditions } from "./types";

// 몸 상태가 담긴 조건은 서버에 저장하지 않고 주소에도 넣지 않는다. 이 브라우저에만 둔다.
const KEY = "kc-conditions";
const DRAFT = "kc-sentence";
const listeners = new Set<() => void>();
let cache: { raw: string | null; value: Conditions } = { raw: null, value: EMPTY };

function read(): Conditions {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {}
  if (raw !== cache.raw) {
    let value = EMPTY;
    try {
      value = { ...EMPTY, ...(raw ? JSON.parse(raw) : {}) };
    } catch {}
    cache = { raw, value };
  }
  return cache.value;
}

export function saveConditions(next: Conditions) {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    cache = { raw: cache.raw, value: next };
  }
  listeners.forEach((f) => f());
}

export function clearConditions() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
  listeners.forEach((f) => f());
}

const subscribe = (f: () => void) => {
  listeners.add(f);
  addEventListener("storage", f);
  return () => {
    listeners.delete(f);
    removeEventListener("storage", f);
  };
};

/** [조건, 브라우저에서 읽었는지] */
export function useConditions(): [Conditions, boolean] {
  const value = useSyncExternalStore(subscribe, read, () => EMPTY);
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  return [value, ready];
}

export const setDraft = (text: string) => {
  try {
    sessionStorage.setItem(DRAFT, text);
  } catch {}
};

export function takeDraft(): string {
  try {
    const text = sessionStorage.getItem(DRAFT) ?? "";
    sessionStorage.removeItem(DRAFT);
    return text;
  } catch {
    return "";
  }
}
