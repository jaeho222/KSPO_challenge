"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import ConditionForm from "./ConditionForm";
import { CourtArt } from "./Floor";
import MatchList from "./MatchList";
import { rememberRegion } from "./RegionForm";
import PageHead from "./PageHead";
import SentenceForm from "./SentenceForm";
import { call, messageOf } from "@/lib/client";
import { differs, EMPTY, FIELD_LABEL, overlay, relaxText, valueText, without, type Conditions, type Interpretation } from "@/lib/conditions";
import { dateText, josa } from "@/lib/format";
import { saveConditions, takeDraft, useConditions } from "@/lib/store";
import type { RecommendOut, Region } from "@/lib/types";

type Read = { text: string; result: Interpretation; ai?: Interpretation; waiting: boolean };
type Answer = { key: string; data?: RecommendOut; error?: string };

export default function Finder({ regions }: { regions: Region[] }) {
  const [conditions, ready] = useConditions();
  const [read, setRead] = useState<Read | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [answer, setAnswer] = useState<Answer>({ key: "" });
  const [page, setPage] = useState(1);
  const [again, setAgain] = useState(0);
  const results = useRef<HTMLHeadingElement>(null);
  const started = useRef(false);

  const change = (next: Conditions) => {
    setPage(1);
    saveConditions(next);
    if (next.region?.includes(" ") || next.region === "세종시") rememberRegion(next.region);
  };

  async function interpret(text: string) {
    setBusy(true);
    setError("");
    try {
      const { result, follow_up } = await call<{ result: Interpretation; follow_up: string | null }>("/interpret", "POST", { text });
      // 새 문장은 새로 찾는 것이다. 지역만 지난번 것을 이어 쓴다.
      const kept = result.region_candidates?.length ? null : conditions.region;
      change({ ...overlay(EMPTY, result.conditions as Conditions), region: result.conditions.region ?? kept });
      setRead({ text, result, waiting: Boolean(follow_up) });
      if (follow_up) void waitForAi(follow_up, text);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  async function waitForAi(id: string, text: string) {
    for (let i = 0; i < 12; i++) {
      await new Promise((r) => setTimeout(r, 1000));
      const res = await call<{ status: string; result: Interpretation | null }>(`/interpret/${id}`).catch(() => null);
      if (res?.status === "pending") continue;
      setRead((r) => (r?.text === text ? { ...r, waiting: false, ai: res?.result ?? undefined } : r));
      return;
    }
    setRead((r) => (r?.text === text ? { ...r, waiting: false } : r));
  }

  useEffect(() => {
    if (!ready || started.current) return;
    started.current = true;
    const text = takeDraft();
    // 앞 화면에서 넘겨받은 문장이 있을 때 한 번만 읽는다.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (text) void interpret(text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const key = JSON.stringify([conditions, page, again]);
  useEffect(() => {
    if (!ready || !conditions.region) return;
    let live = true;
    const timer = setTimeout(async () => {
      try {
        const data = await call<RecommendOut>("/recommend", "POST", { conditions, page });
        if (live) setAnswer({ key, data });
      } catch (e) {
        if (live) setAnswer({ key, error: messageOf(e) });
      }
    }, 200);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [key, ready, conditions, page]);

  const loading = Boolean(conditions.region) && answer.key !== key;
  const data = conditions.region ? answer.data : undefined;
  const set = Object.keys(FIELD_LABEL).filter((f) => valueText(f, conditions));
  const aiDiff = read?.ai ? differs(read.ai.conditions as Conditions, { ...conditions, region: read.ai.conditions.region ?? null }) : [];
  const notices = read ? [...new Map([...(read.result.notices ?? []), ...(read.ai?.notices ?? [])].map((n) => [n.text, n])).values()] : [];
  const pages = data ? Math.ceil(data.total / data.size) : 0;

  return (
    <>
      <PageHead floor="종합체육시설" title="강좌 찾기" />
      <div className="page pt-7">
      <div>
        <SentenceForm busy={busy} onSend={interpret} />
        {error ? (
          <p role="alert" className="mt-2 font-semibold text-bad">
            {error}
          </p>
        ) : null}
      </div>

      {read ? (
        <section aria-label="문장을 읽은 결과" aria-live="polite" className="mt-6 bg-panel px-5 py-5">
          <p className="text-mute">“{read.text}”</p>
          {read.result.evidence?.length ? (
            <>
              <h2 className="sign mt-1 text-[1.35rem]">이렇게 읽었어요. 틀린 곳은 아래 조건에서 고쳐 주세요.</h2>
              <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-1">
                {[...new Set(read.result.evidence.map((e) => e.field))].map((field) => (
                  <div key={field} className="flex items-baseline gap-2">
                    <dt className="text-[0.95rem] text-mute">
                      ‘{read.result.evidence!.filter((e) => e.field === field).map((e) => e.phrase).join(", ")}’
                    </dt>
                    <dd className="font-bold">{valueText(field, read.result.conditions as Conditions) ?? "지역을 골라 주세요"}</dd>
                  </div>
                ))}
              </dl>
            </>
          ) : (
            <h2 className="sign mt-1 text-[1.35rem]">조건으로 읽을 말을 찾지 못했어요. 아래에서 직접 골라 주세요.</h2>
          )}
          {read.waiting ? <p className="mt-2 text-mute">AI가 문장을 한 번 더 읽고 있어요. 기다리지 않고 바로 쓰셔도 돼요.</p> : null}
          {read.ai && aiDiff.length ? (
            <div className="mt-4 border-2 border-ink bg-paper p-4">
              <p className="font-bold">AI는 다르게 읽었어요</p>
              <p>
                {aiDiff.map((f) => `${FIELD_LABEL[f]}: ${valueText(f, read.ai!.conditions as Conditions) ?? "없음"}`).join(" / ")}
              </p>
              <button
                className="btn-line mt-2"
                onClick={() => {
                  change({ ...(read.ai!.conditions as Conditions), region: read.ai!.conditions.region ?? conditions.region });
                  setRead({ ...read, result: read.ai!, ai: undefined });
                }}
              >
                AI가 읽은 조건으로 바꾸기
              </button>
            </div>
          ) : null}
          {read.result.region_candidates?.length && !conditions.region ? (
            <div className="mt-3">
              <p className="font-bold">어느 곳인가요?</p>
              <div className="mt-1 flex flex-wrap gap-2">
                {read.result.region_candidates.map((r) => (
                  <button key={r} className="btn-line" onClick={() => change({ ...conditions, region: r })}>
                    {r}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          {notices.map((n) => (
            <p key={n.text} className={`mt-3 ${n.kind === "care" ? "notice bg-paper" : "text-mute"}`}>
              {n.text}
            </p>
          ))}
        </section>
      ) : null}

      <div className="grid gap-x-12 gap-y-6 pt-8 lg:grid-cols-[21rem_minmax(0,1fr)]">
        <section aria-label="조건" className="no-print">
          <details className="group lg:hidden">
            <summary className="btn-line w-full list-none">조건 고치기{set.length ? ` (${set.length}개 고름)` : ""}</summary>
            <div className="border-2 border-t-0 border-ink p-4">
              <ConditionForm value={conditions} regions={regions} onChange={change} />
            </div>
          </details>
          <div className="hidden lg:block">
            <ConditionForm value={conditions} regions={regions} onChange={change} />
          </div>
        </section>

        <section aria-labelledby="result-title" className="min-w-0">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <h2 id="result-title" ref={results} tabIndex={-1} className="sign text-[2rem] outline-none">
              {!conditions.region ? "먼저 지역을 골라 주세요" : data ? `조건에 맞는 곳 ${data.total}곳` : loading ? "찾고 있어요" : "찾지 못했어요"}
            </h2>
            {set.length ? (
              <button className="btn-text" onClick={() => { change(EMPTY); setRead(null); }}>
                조건 모두 지우기
              </button>
            ) : null}
          </div>
          {busy ? (
            <CourtArt sport="테니스" draw className="h-16 w-full text-track" />
          ) : null}
          <p role="status" className="sr-only">
            {loading ? "찾고 있어요" : data ? `${data.total}곳을 찾았어요` : ""}
          </p>
          {set.length ? (
            <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="지금 조건">
              {set.map((f) => (
                <li key={f} className="flex items-center bg-solid pl-3 font-semibold text-on-solid">
                  <span>{valueText(f, conditions)}</span>
                  <button className="flex size-9 items-center justify-center text-[1.2rem] hover:bg-track hover:text-on-track" onClick={() => change(without(f, conditions))} aria-label={`${FIELD_LABEL[f]} 조건 빼기`}>
                    ×
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {conditions.pain.length && !notices.some((n) => n.kind === "care") ? (
            <p className="notice mt-3">
              <b>{josa(conditions.pain.join(", "), "이", "가")} 불편하시면</b> 등록하기 전에 의사나 물리치료사와 먼저 상의해 주세요. 뛰거나 급히 방향을 바꾸는
              종목은 뒤로 뒀어요.
            </p>
          ) : null}
          {conditions.pain.length ? (
            <p className="mt-2">
              집에서 할{" "}
              <Link href="/exercise" className="link font-semibold">
                {conditions.pain.join(", ")} 표준운동 영상
              </Link>
              도 있어요.
            </p>
          ) : null}
          {conditions.accessible ? (
            <p className="mt-3 text-[0.95rem] text-mute">
              장애인스포츠강좌이용권에 등록된 곳이에요. 경사로나 엘리베이터가 있는지는 데이터에 없으니 전화로 확인해 주세요.
            </p>
          ) : null}

          {!conditions.region ? (
            <p className="mt-3">지역을 고르면 그 지역에 등록된 시설과 강좌를 바로 보여드려요.</p>
          ) : null}
          {answer.key === key && answer.error ? (
            <div role="alert" className="mt-3">
              <p className="font-semibold text-bad">{answer.error}</p>
              <button className="btn-line mt-2" onClick={() => setAgain(again + 1)}>
                다시 찾기
              </button>
            </div>
          ) : null}

          {data ? (
            <div className={loading ? "opacity-60" : ""} aria-busy={loading}>
              {Object.keys(data.relax).length ? (
                <div className="mt-5 bg-panel px-5 py-5">
                  <p className="font-bold">{data.total ? "조건에 맞는 곳이 적어요." : "모든 조건에 맞는 곳은 없어요."} 조건 하나를 바꾸면 더 나와요.</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {Object.entries(data.relax).map(([f, n]) => (
                      <button key={f} className="btn-line" onClick={() => change(f === "region" ? { ...conditions, region: conditions.region!.split(" ")[0] } : without(f, conditions))}>
                        {relaxText(f, n, conditions)}
                      </button>
                    ))}
                  </div>
                </div>
              ) : !data.total ? (
                <p className="mt-5 bg-panel px-5 py-5 font-bold">이 지역에는 맞는 곳이 없어요. 조건을 두 개 이상 빼 보세요.</p>
              ) : null}
              <MatchList items={data.items} />
              {pages > 1 ? (
                <nav aria-label="결과 쪽" className="mt-6 flex items-center justify-center gap-4">
                  <button className="btn-line" disabled={page <= 1} onClick={() => { setPage(page - 1); results.current?.focus(); }}>
                    이전
                  </button>
                  <span className="tabular-nums">
                    {pages}쪽 중 {page}쪽
                  </span>
                  <button className="btn-line" disabled={page >= pages} onClick={() => { setPage(page + 1); results.current?.focus(); }}>
                    다음
                  </button>
                </nav>
              ) : null}
              <p className="mt-6 text-[0.95rem] text-mute">
                {dateText(data.collected_on)}에 받은 공공데이터예요. 요일, 시간, 금액이 바뀌었을 수 있어요.
              </p>
            </div>
          ) : null}
        </section>
      </div>
      </div>
    </>
  );
}
