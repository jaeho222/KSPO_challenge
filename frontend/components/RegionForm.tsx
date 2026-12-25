"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import RegionPicker from "./RegionPicker";
import type { Region } from "@/lib/types";

export const rememberRegion = (name: string) => {
  document.cookie = `kc_region=${encodeURIComponent(name)}; path=/; max-age=31536000; samesite=lax`;
};

export default function RegionForm({ regions, now, path = "/" }: { regions: Region[]; now: string; path?: string }) {
  const router = useRouter();
  const [region, setRegion] = useState<string | null>(now);
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!region) return;
        rememberRegion(region);
        router.push(`${path}?region=${encodeURIComponent(region)}`);
      }}
    >
      <RegionPicker regions={regions} value={region} onChange={setRegion} />
      <button className="btn-line w-full" disabled={!region}>
        이 동네 보기
      </button>
    </form>
  );
}
