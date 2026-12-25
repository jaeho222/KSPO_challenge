"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import RegionPicker from "./RegionPicker";
import type { Region } from "@/lib/types";

export const rememberRegion = (name: string) => {
  document.cookie = `kc_region=${encodeURIComponent(name)}; path=/; max-age=31536000; samesite=lax`;
};

export default function RegionForm({ regions, now, path = "/", stack = false }: { regions: Region[]; now: string; path?: string; stack?: boolean }) {
  const router = useRouter();
  const [region, setRegion] = useState<string | null>(now);
  return (
    <form
      className={`grid w-full gap-2 ${stack ? "" : "sm:w-auto sm:grid-cols-[20rem_auto] sm:items-end"}`}
      onSubmit={(e) => {
        e.preventDefault();
        if (!region) return;
        rememberRegion(region);
        router.push(`${path}?region=${encodeURIComponent(region)}`);
      }}
    >
      <RegionPicker regions={regions} value={region} onChange={setRegion} bare />
      <button className="btn-line min-h-12" disabled={!region}>
        동네 바꾸기
      </button>
    </form>
  );
}
