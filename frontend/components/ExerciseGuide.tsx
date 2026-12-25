"use client";

import { useEffect, useState } from "react";
import Clip from "./Clip";
import { call, messageOf } from "@/lib/client";
import { AGES, GOALS, PAINS, type Conditions } from "@/lib/conditions";
import { saveConditions, useConditions } from "@/lib/store";
import type { Exercise, VideoGroup } from "@/lib/types";

export default function ExerciseGuide() {
  const [c, ready] = useConditions();
  const [got, setGot] = useState<{ key: string; data?: Exercise; error?: string }>({ key: "" });
  const key = JSON.stringify([c.age, c.goals, c.pain]);

  useEffect(() => {
    if (!ready) return;
    let live = true;
    const [age, goals, pain] = JSON.parse(key);
    call<Exercise>("/exercise", "POST", { age, goals, pain })
      .then((data) => live && setGot({ key, data }))
      .catch((e) => live && setGot({ key, error: messageOf(e) }));
    return () => {
      live = false;
    };
  }, [key, ready]);

  const toggle = (field: "pain" | "goals", value: string) => {
    const list = c[field] as string[];
    saveConditions({ ...c, [field]: list.includes(value) ? list.filter((x) => x !== value) : [...list, value] } as Conditions);
  };
  const d = got.data;
  return (
    <div className="page pt-5">
      <h1 className="text-[1.6rem] font-extrabold">집에서 따라 할 운동 영상</h1>
      <p className="mt-1 text-mute">국민체력100이 만든 영상이에요. 고른 내용은 이 기기에만 저장돼요.</p>

      <section aria-label="맞춤 조건" className="mt-4 grid gap-x-8 gap-y-4 border-y-2 border-ink py-4 md:grid-cols-[9rem_auto_1fr]">
        <label className="block">
          <span className="mb-1.5 block font-extrabold">나이</span>
          <select className="field" value={c.age ?? ""} onChange={(e) => saveConditions({ ...c, age: (e.target.value || null) as Conditions["age"] })}>
            <option value="">상관없음</option>
            {AGES.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </label>
        <Picks legend="불편한 곳" options={PAINS.map((p) => [p, p])} on={c.pain} flip={(v) => toggle("pain", v)} />
        <Picks legend="운동 목적" options={Object.entries(GOALS)} on={c.goals} flip={(v) => toggle("goals", v)} />
      </section>

      {got.error ? (
        <p role="alert" className="mt-4 font-semibold text-bad">
          {got.error}
        </p>
      ) : null}
      {!d ? <p className="mt-6">{got.error ? "" : "영상을 불러오고 있어요."}</p> : null}
      {d ? (
        <div className="mt-6 space-y-10">
          {d.rehab.length ? (
            <section aria-labelledby="rehab">
              <h2 id="rehab" className="text-[1.3rem] font-extrabold">
                불편한 곳을 위한 표준운동
              </h2>
              <p className="mt-2 border-2 border-ink p-3 font-semibold">
                하다가 아프면 바로 멈추고 의사나 물리치료사와 상의해 주세요. 치료를 대신하는 영상이 아니에요.
              </p>
              <Groups groups={d.rehab} />
            </section>
          ) : null}
          {d.routine_topic && d.routine.length ? (
            <section aria-labelledby="routine">
              <h2 id="routine" className="text-[1.3rem] font-extrabold">
                {d.routine_topic} 순서대로 따라 하기
              </h2>
              <Groups groups={d.routine} />
            </section>
          ) : null}
          {d.guide.length ? (
            <section aria-labelledby="guide">
              <h2 id="guide" className="text-[1.3rem] font-extrabold">
                목적별 운동 방법
              </h2>
              <Groups groups={d.guide} />
            </section>
          ) : null}
          {d.weekly.length ? (
            <section aria-labelledby="weekly">
              <h2 id="weekly" className="text-[1.3rem] font-extrabold">
                이번 주 표준 운동({d.week})
              </h2>
              <p className="text-mute">4주 과정을 한 주씩 돌아가며 보여드려요. 한 영상에 순서대로 들어 있어요.</p>
              <div className="mt-3 grid gap-x-8 border-t border-ink md:grid-cols-3">
                {d.weekly.map((g) => (
                  <div key={g.title} className="border-b border-hair py-3">
                    <h3 className="font-extrabold">{g.title}</h3>
                    <ol className="mt-1 list-inside list-decimal">
                      {g.videos.map((v) => (
                        <li key={v.id}>{v.title}</li>
                      ))}
                    </ol>
                  </div>
                ))}
              </div>
              <div className="mt-3 max-w-xl">
                <Clip url={d.weekly[0].videos[0].url} title={`${d.week} 표준 운동`} />
              </div>
            </section>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function Picks({ legend, options, on, flip }: { legend: string; options: [string, string][]; on: string[]; flip: (v: string) => void }) {
  return (
    <fieldset>
      <legend className="mb-1.5 font-extrabold">{legend}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map(([v, label]) => (
          <label key={v} className="pick">
            <input type="checkbox" checked={on.includes(v)} onChange={() => flip(v)} />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Groups({ groups }: { groups: VideoGroup[] }) {
  return groups.map((g) => (
    <div key={g.title} className="mt-4">
      <h3 className="font-extrabold">{g.title}</h3>
      {g.why ? <p className="text-[0.95rem] text-mute">{g.why}</p> : null}
      <ul className="mt-1 grid gap-x-8 border-t border-ink md:grid-cols-2">
        {g.videos.map((v) => (
          <li key={v.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-hair py-3">
            <p className="min-w-0 flex-1 basis-40">
              <b>{v.title}</b>
              <span className="block text-[0.9rem] text-mute">
                {[v.part, v.tool ? `준비물 ${v.tool}` : "", v.place].filter(Boolean).join(", ") || v.description}
              </span>
            </p>
            <Clip url={v.url} title={v.title} />
          </li>
        ))}
      </ul>
    </div>
  ));
}
