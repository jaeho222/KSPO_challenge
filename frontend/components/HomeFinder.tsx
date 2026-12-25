"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CourtArt } from "./Floor";
import RegionPicker from "./RegionPicker";
import { rememberRegion } from "./RegionForm";
import { AGES, DAY_GROUPS, DAYS, EMPTY, TIMES, type Conditions } from "@/lib/conditions";
import { saveConditions, setDraft } from "@/lib/store";
import type { Region } from "@/lib/types";

/** 코트 위의 찾기 창. 몸 상태가 담길 수 있어 고른 값과 문장은 주소에 싣지 않는다. */
export default function HomeFinder({ regions, region: first, photo }: { regions: Region[]; region: string; photo: React.ReactNode }) {
  const router = useRouter();
  const [region, setRegion] = useState<string | null>(first);
  const [age, setAge] = useState("");
  const [days, setDays] = useState("");
  const [time, setTime] = useState("");
  const [text, setText] = useState("");
  const [drawing, setDrawing] = useState(false);

  function go() {
    setDrawing(true);
    // 코트 선이 그려지는 동안만 기다린다. 움직임을 줄인 기기에서는 바로 넘어간다.
    setTimeout(() => router.push("/find"), matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 420);
  }

  return (
    <section aria-label="강좌 찾기" className="floor relative overflow-hidden" style={{ "--floor": "#8f2413", "--on-floor": "#ffffff" } as React.CSSProperties}>
      <div className="relative h-[min(15.5rem,66vw)] lg:absolute lg:inset-0 lg:h-auto" aria-hidden="true">
        <CourtArt sport="종합체육시설" className="absolute inset-0 size-full" />
        {photo}
        {drawing ? <CourtArt sport="농구" draw className="absolute inset-0 size-full text-white [&_path]:[stroke-width:.7]" /> : null}
      </div>
      <div className="relative mx-auto max-w-[78rem] lg:px-9 lg:py-14">
        <div className="bg-paper px-4 py-6 text-ink sm:px-6 lg:w-[31rem] lg:p-7 lg:outline-[3px] lg:outline-offset-[9px] lg:outline-white">
          <h1 className="sign text-[2.2rem] lg:text-[2.6rem]">
            누가, 언제, 어디서
            <br />
            운동하세요?
          </h1>
          <form
            className="mt-4 space-y-2.5"
            onSubmit={(e) => {
              e.preventDefault();
              if (!region) return;
              const found = days in DAY_GROUPS ? DAY_GROUPS[days] : days ? [DAYS.indexOf(days)] : [];
              saveConditions({ ...EMPTY, region, age: (age || null) as Conditions["age"], days: found, times: (time ? [time] : []) as Conditions["times"] });
              if (regions.some((r) => r.name === region)) rememberRegion(region);
              go();
            }}
          >
            <Row name="누가">
              <select aria-label="운동할 사람의 나이" className="field" value={age} onChange={(e) => setAge(e.target.value)}>
                <option value="">나이 상관없음</option>
                {AGES.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </Row>
            <Row name="언제">
              <div className="grid grid-cols-2 gap-2">
                <select aria-label="요일" className="field" value={days} onChange={(e) => setDays(e.target.value)}>
                  <option value="">아무 요일</option>
                  {Object.keys(DAY_GROUPS).map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                  {DAYS.map((d) => (
                    <option key={d} value={d}>
                      {d}요일
                    </option>
                  ))}
                </select>
                <select aria-label="시간" className="field" value={time} onChange={(e) => setTime(e.target.value)}>
                  <option value="">아무 때나</option>
                  {TIMES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </div>
            </Row>
            <Row name="어디서">
              <RegionPicker regions={regions} value={region} onChange={setRegion} allowSido bare />
            </Row>
            <button className="btn w-full text-[1.2rem]" disabled={!region}>
              맞는 강좌 찾기
            </button>
          </form>
          <form
            className="mt-5"
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim().length < 2) return;
              setDraft(text.trim());
              go();
            }}
          >
            <label htmlFor="sentence" className="mb-1.5 block font-bold">
              말하듯 적어도 찾아드려요
            </label>
            <div className="flex">
              <input
                id="sentence"
                className="field min-w-0 flex-1 border-r-0"
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={200}
                autoComplete="off"
                placeholder="무릎이 안 좋은 60대 어머니"
              />
              <button className="btn-line shrink-0">문장으로 찾기</button>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}

function Row({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[3.6rem_minmax(0,1fr)] items-center">
      <span className="sign text-[1.25rem]" aria-hidden="true">
        {name}
      </span>
      {children}
    </div>
  );
}
