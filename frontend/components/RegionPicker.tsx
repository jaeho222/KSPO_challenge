"use client";

import { useId, useState } from "react";
import type { Region } from "@/lib/types";

/** 시도와 시군구 두 칸으로 고른다. 시도 전체를 고를 수 있는지는 화면마다 다르다. */
export default function RegionPicker({
  regions,
  value,
  onChange,
  allowSido = false,
  bare = false,
}: {
  regions: Region[];
  value: string | null;
  onChange: (region: string | null) => void;
  allowSido?: boolean;
  /** 이름표를 눈에 보이지 않게 둔다 */
  bare?: boolean;
}) {
  const id = useId();
  const current = regions.find((r) => r.name === value);
  const [picked, setPicked] = useState<string | null>(null);
  const sidos = [...new Set(regions.map((r) => r.sido))].sort((a, b) => a.localeCompare(b, "ko"));
  const sido = current?.sido ?? (value && sidos.includes(value) ? value : null) ?? picked ?? "";
  const inside = regions.filter((r) => r.sido === sido);
  return (
    <div className="grid grid-cols-2 gap-2">
      <div>
        <label htmlFor={`${id}-sido`} className={bare ? "sr-only" : "mb-1 block text-[0.95rem]"}>
          시·도
        </label>
        <select
          id={`${id}-sido`}
          className="field"
          value={sido}
          onChange={(e) => {
            const next = e.target.value;
            setPicked(next);
            const only = regions.filter((r) => r.sido === next);
            onChange(only.length === 1 ? only[0].name : allowSido && next ? next : null);
          }}
        >
          <option value="">고르기</option>
          {sidos.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={`${id}-sigungu`} className={bare ? "sr-only" : "mb-1 block text-[0.95rem]"}>
          시·군·구
        </label>
        <select
          id={`${id}-sigungu`}
          className="field"
          disabled={!sido}
          value={current?.name ?? ""}
          onChange={(e) => onChange(e.target.value || (allowSido ? sido : null))}
        >
          <option value="">{allowSido && sido ? `${sido} 전체` : "고르기"}</option>
          {inside.map((r) => (
            <option key={r.name} value={r.name}>
              {r.sigungu}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
