"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import Clip from "./Clip";
import { call, messageOf } from "@/lib/client";
import { dateText } from "@/lib/format";
import { saveConditions, useConditions } from "@/lib/store";
import type { RecordOut, Standards } from "@/lib/types";

const DEFAULT_AGE: Record<string, number> = { "10대": 16, "20대": 25, "30대": 35, "40대": 45, "50대": 55, "60대": 65, "70대 이상": 72 };

export default function FitnessCheck() {
  const [c, ready] = useConditions();
  const [typed, setTyped] = useState<string | null>(null);
  const [mine, setMine] = useState<Record<string, number>>({});
  const [got, setGot] = useState<{ key: string; data?: Standards; error?: string }>({ key: "" });
  const age = Number(typed ?? DEFAULT_AGE[c.age ?? ""] ?? 45);
  const sex = c.sex ?? "여성";
  const key = `age=${age}&sex=${encodeURIComponent(sex)}`;
  const valid = age >= 11 && age <= 110;

  useEffect(() => {
    if (!ready) return;
    call<Record<string, number>>("/fitness/records").then(setMine).catch(() => {});
  }, [ready]);
  useEffect(() => {
    if (!ready || !valid) return;
    let live = true;
    const timer = setTimeout(
      () =>
        call<Standards>(`/fitness/standards?${key}`)
          .then((data) => live && setGot({ key, data }))
          .catch((e) => live && setGot({ key, error: messageOf(e) })),
      250,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [key, ready, valid]);

  const d = got.data;
  return (
    <div className="page pt-5">
      <h1 className="text-[1.6rem] font-extrabold">내 체력은 몇 등급일까</h1>
      <p className="mt-1">국민체력100 인증기준표로 바로 비교해 드려요. 아는 항목만 재서 적으면 돼요.</p>
      <div className="mt-4 flex flex-wrap items-end gap-x-6 gap-y-3 border-y-2 border-ink py-4">
        <label className="block w-28">
          <span className="mb-1 block font-extrabold">만 나이</span>
          <input className="field tabular-nums" type="number" inputMode="numeric" min={11} max={110} value={typed ?? (ready ? String(age) : "")} onChange={(e) => setTyped(e.target.value)} />
        </label>
        <fieldset>
          <legend className="mb-1 font-extrabold">성별</legend>
          <div className="flex gap-2">
            {(["여성", "남성"] as const).map((s) => (
              <label key={s} className="pick">
                <input type="radio" name="sex" checked={sex === s} onChange={() => saveConditions({ ...c, sex: s })} />
                {s}
              </label>
            ))}
          </div>
        </fieldset>
        {d ? (
          <p className="text-[0.95rem] text-mute">
            {d.stage}, 만 {d.age_min}
            {d.age_max > 110 ? "세 이상" : d.age_max > d.age_min ? `~${d.age_max}세` : "세"} {d.sex} 기준
          </p>
        ) : null}
      </div>
      {!valid && ready ? <p role="alert" className="mt-3 font-semibold text-bad">기준표는 만 11세부터 있어요. 나이를 확인해 주세요.</p> : null}
      {got.error ? <p role="alert" className="mt-3 font-semibold text-bad">{got.error}</p> : null}
      <p className="mt-4 border-2 border-ink p-3 font-semibold">
        어지럽거나 아프면 재지 마세요. 심장이나 혈압 문제로 치료를 받고 있으면 의사와 먼저 상의해 주세요.
      </p>
      {d ? (
        <>
          <ul className="mt-4 border-t border-ink">
            {d.items.map((item) => (
              <Item key={`${item.item}${d.age_min}${sex}`} item={item} age={age} sex={sex} region={c.region ?? ""} last={mine[item.item]} />
            ))}
          </ul>
          <p className="mt-4 text-[0.9rem] text-mute">
            기준표는 {dateText(d.collected_on)}에 국민체력100 누리집에서 정리했어요. 정식 인증은 국민체력100 인증센터에서 받을 수 있어요. 순위는
            이곳에 기록을 남긴 사람끼리 비교한 값이고, 세 명이 넘어야 보여드려요.
          </p>
        </>
      ) : null}
    </div>
  );
}

function Item({ item, age, sex, region, last }: { item: Standards["items"][number]; age: number; sex: string; region: string; last?: number }) {
  const [c] = useConditions();
  const [result, setResult] = useState<RecordOut | null>(null);
  const [value, setValue] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const grades = Object.entries(item.grades).sort((a, b) => Number(b[0]) - Number(a[0]));
  const than = item.direction === "higher" ? "이상" : "이하";
  return (
    <li className="grid gap-x-8 gap-y-3 border-b border-ink py-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div>
        <h2 className="text-[1.1rem] font-extrabold">
          {item.item} <span className="text-[0.9rem] font-normal text-mute">{item.unit ? `단위 ${item.unit}` : ""}</span>
        </h2>
        <ol className="mt-2 flex border border-line text-center tabular-nums">
          {grades.map(([g, v]) => {
            const here = result?.grade === Number(g);
            return (
              <li key={g} className={`flex-1 border-l border-line py-1 first:border-l-0 ${here ? "bg-solid font-extrabold text-on-solid" : ""}`}>
                <span className="block text-[0.9rem]">
                  {g}등급{here ? " (나)" : ""}
                </span>
                {v} {than}
              </li>
            );
          })}
        </ol>
      </div>
      <div>
        <form
          className="flex items-end gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const v = Number(new FormData(e.currentTarget).get("value"));
            setBusy(true);
            setError("");
            try {
              setResult(await call<RecordOut>("/fitness/records", "POST", { age, sex, item: item.item, value: v, region }));
              setValue(v);
            } catch (err) {
              setError(messageOf(err));
            } finally {
              setBusy(false);
            }
          }}
        >
          <label className="block flex-1">
            <span className="mb-1 block text-[0.9rem]">
              내 기록{last !== undefined ? ` (지난번 ${last})` : ""}
              <span className="sr-only">, {item.item}</span>
            </span>
            <input name="value" type="number" step="any" required className="field tabular-nums" />
          </label>
          <button className="btn" disabled={busy} aria-label={`${item.item} 등급 보기`}>
            등급 보기
          </button>
        </form>
        <div aria-live="polite">
          {error ? <p className="mt-2 font-semibold text-bad">{error}</p> : null}
          {result ? (
            <div className="mt-2 border-l-4 border-point pl-3">
              <p className="font-extrabold">
                {value} {item.unit}: {result.grade ? `${result.grade}등급 기준을 넘었어요` : "아직 등급 기준에 닿지 않았어요"}
              </p>
              {result.next_grade ? (
                <p>
                  {result.next_grade}등급은 {result.next_value} {than}이에요.
                </p>
              ) : null}
              <p className="text-[0.95rem] text-mute">
                {result.nation.top_percent
                  ? `기록을 남긴 ${result.nation.people}명 가운데 상위 ${result.nation.top_percent}%예요.`
                  : `비교할 기록이 아직 ${result.nation.people}명뿐이라 순위는 보여드리지 않아요.`}
                {result.region.top_percent ? ` ${region}에서는 ${result.region.people}명 가운데 상위 ${result.region.top_percent}%예요.` : ""}
              </p>
              {c.level === result.level ? (
                <p className="mt-1">
                  강좌 단계를 <b>{result.level}</b>에 맞췄어요.{" "}
                  <Link href="/find" className="link font-semibold">
                    강좌 보러 가기
                  </Link>
                </p>
              ) : (
                <button className="btn-line mt-2" onClick={() => saveConditions({ ...c, level: result.level })}>
                  강좌 찾는 단계를 ‘{result.level}’에 맞추기
                </button>
              )}
            </div>
          ) : null}
          {item.measure_url ? (
            <div className="mt-2">
              <Clip url={item.measure_url} title={item.item} label="재는 방법 보기" />
            </div>
          ) : null}
        </div>
      </div>
    </li>
  );
}
