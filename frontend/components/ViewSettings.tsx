"use client";

import { useEffect, useRef, useState } from "react";
import { SIZES, THEMES, type View } from "@/lib/view";

export default function ViewSettings({ initial }: { initial: View }) {
  const [view, setView] = useState(initial);
  const box = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const close = (e: Event) => {
      if (!box.current?.open) return;
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current.contains(e.target as Node)) {
        box.current.open = false;
        if (e instanceof KeyboardEvent) box.current.querySelector("summary")?.focus();
      }
    };
    addEventListener("keydown", close);
    addEventListener("pointerdown", close);
    return () => {
      removeEventListener("keydown", close);
      removeEventListener("pointerdown", close);
    };
  }, []);

  function change(next: View) {
    setView(next);
    document.documentElement.dataset.theme = next.theme;
    document.documentElement.dataset.size = next.size;
    document.cookie = `kc_view=${next.theme}.${next.size}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    <details ref={box} className="relative">
      <summary className="btn-text list-none">글자와 화면</summary>
      <div className="absolute right-0 z-40 mt-1 w-[min(19rem,calc(100vw-2rem))] border-[3px] border-ink bg-paper p-4">
        <Choices legend="글자 크기" name="size" options={SIZES} value={view.size} onChange={(size) => change({ ...view, size })} />
        <div className="h-4" />
        <Choices legend="화면" name="theme" options={THEMES} value={view.theme} onChange={(theme) => change({ ...view, theme })} />
      </div>
    </details>
  );
}

function Choices<T extends string>(p: {
  legend: string;
  name: string;
  options: Record<T, string>;
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 font-bold">{p.legend}</legend>
      <div className="flex flex-wrap gap-2">
        {(Object.entries(p.options) as [T, string][]).map(([key, label]) => (
          <label key={key} className="pick">
            <input type="radio" name={p.name} checked={p.value === key} onChange={() => p.onChange(key)} />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
