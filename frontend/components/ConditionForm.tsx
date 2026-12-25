"use client";

import { useState } from "react";
import RegionPicker from "./RegionPicker";
import { AGES, DAYS, DISABILITIES, GOALS, LEVELS, PAINS, SPORTS, TIMES, type Conditions } from "@/lib/conditions";
import type { Region } from "@/lib/types";

const COMMON = 8;

export default function ConditionForm({ value, regions, onChange }: { value: Conditions; regions: Region[]; onChange: (c: Conditions) => void }) {
  const [allSports, setAllSports] = useState(false);
  const set = (over: Partial<Conditions>) => onChange({ ...value, ...over });
  const toggle = <K extends keyof Conditions>(key: K, item: unknown) => {
    const list = value[key] as unknown[];
    set({ [key]: list.includes(item) ? list.filter((x) => x !== item) : [...list, item] } as Partial<Conditions>);
  };
  const shown = allSports ? SPORTS : SPORTS.filter((s, i) => i < COMMON || value.sports.includes(s));
  return (
    <form className="space-y-6" onSubmit={(e) => e.preventDefault()} aria-label="찾는 조건">
      <Group legend="어디서">
        <div className="w-full">
          <RegionPicker regions={regions} value={value.region} onChange={(region) => set({ region })} allowSido />
        </div>
      </Group>
      <Group legend="언제">
        <Checks options={DAYS.map((d, i) => [i, d])} on={(i) => value.days.includes(i)} flip={(i) => toggle("days", i)} />
        <span className="basis-full" />
        <Checks options={TIMES.map((t) => [t, t])} on={(t) => value.times.includes(t)} flip={(t) => toggle("times", t)} />
      </Group>
      <Group legend="누가">
        <div className="grid w-full grid-cols-2 gap-2">
          <label className="block">
            <span className="mb-1 block text-[0.95rem]">나이</span>
            <select className="field" value={value.age ?? ""} onChange={(e) => set({ age: (e.target.value || null) as Conditions["age"] })}>
              <option value="">상관없음</option>
              {AGES.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-[0.95rem]">성별</span>
            <select className="field" value={value.sex ?? ""} onChange={(e) => set({ sex: (e.target.value || null) as Conditions["sex"] })}>
              <option value="">상관없음</option>
              <option>여성</option>
              <option>남성</option>
            </select>
          </label>
        </div>
      </Group>
      <Group legend="불편한 곳">
        <Checks options={PAINS.map((p) => [p, p])} on={(p) => value.pain.includes(p)} flip={(p) => toggle("pain", p)} />
      </Group>
      <Group legend="종목">
        <Checks options={shown.map((s) => [s, s])} on={(s) => value.sports.includes(s)} flip={(s) => toggle("sports", s)} />
        <button type="button" className="btn-text" aria-expanded={allSports} onClick={() => setAllSports(!allSports)}>
          {allSports ? "종목 접기" : `종목 ${SPORTS.length}가지 모두 보기`}
        </button>
        {value.exclude_sports.length ? (
          <p className="w-full">
            빼고 찾는 종목: <b>{value.exclude_sports.join(", ")}</b>{" "}
            <button type="button" className="btn-text" onClick={() => set({ exclude_sports: [] })}>
              다시 넣기
            </button>
          </p>
        ) : null}
      </Group>
      <Group legend="운동 목적">
        <Checks options={Object.entries(GOALS) as [Conditions["goals"][number], string][]} on={(g) => value.goals.includes(g)} flip={(g) => toggle("goals", g)} />
      </Group>
      <Group legend="단계와 금액">
        <div className="grid w-full grid-cols-2 gap-2">
          <label className="block">
            <span className="mb-1 block text-[0.95rem]">단계</span>
            <select className="field" value={value.level ?? ""} onChange={(e) => set({ level: (e.target.value || null) as Conditions["level"] })}>
              <option value="">상관없음</option>
              {LEVELS.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-[0.95rem]">금액</span>
            <select className="field" value={value.max_price ?? ""} onChange={(e) => set({ max_price: Number(e.target.value) || null })}>
              <option value="">상관없음</option>
              {[...new Set([50000, 80000, 100000, 150000, 200000, ...(value.max_price ? [value.max_price] : [])])]
                .sort((a, b) => a - b)
                .map((p) => (
                  <option key={p} value={p}>
                    {p.toLocaleString("ko-KR")}원 이하
                  </option>
                ))}
            </select>
          </label>
        </div>
      </Group>
      <Group legend="장애인 이용권">
        <Checks options={[[true, "장애인스포츠강좌이용권 시설에서 찾기"]]} on={() => value.accessible} flip={() => set({ accessible: !value.accessible, disability_types: [] })} />
        {value.accessible ? (
          <>
            <p className="w-full text-[0.95rem] text-mute">받을 수 있는 장애 유형을 고르면 더 맞는 강좌를 찾아요.</p>
            <Checks options={DISABILITIES.map((d) => [d, d])} on={(d) => value.disability_types.includes(d)} flip={(d) => toggle("disability_types", d)} />
          </>
        ) : null}
      </Group>
    </form>
  );
}

function Group({ legend, children }: { legend: string; children: React.ReactNode }) {
  return (
    <fieldset>
      <legend className="sign mb-2 text-[1.3rem]">{legend}</legend>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </fieldset>
  );
}

function Checks<T extends string | number | boolean>({ options, on, flip }: { options: [T, string][]; on: (v: T) => boolean; flip: (v: T) => void }) {
  return options.map(([key, label]) => (
    <label key={String(key)} className="pick">
      <input type="checkbox" checked={on(key)} onChange={() => flip(key)} />
      {label}
    </label>
  ));
}
