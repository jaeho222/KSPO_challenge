"use client";

import Link from "next/link";
import { useState } from "react";
import PageHead from "./PageHead";
import { call, messageOf } from "@/lib/client";
import { FIELD_LABEL, valueText } from "@/lib/conditions";
import { dateText } from "@/lib/format";
import { clearConditions, useConditions } from "@/lib/store";
import type { Inquiry } from "@/lib/types";

export default function MyInfo({ inquiries: first, records }: { inquiries: Inquiry[]; records: Record<string, number> }) {
  const [c] = useConditions();
  const [inquiries, setInquiries] = useState(first);
  const [error, setError] = useState("");
  const set = Object.keys(FIELD_LABEL).filter((f) => valueText(f, c));
  return (
    <>
    <PageHead floor="기타종목" title="내 정보">
      <p>로그인이 없어서 이 브라우저에서만 보여요. 브라우저 기록을 지우면 내 글을 고치거나 지울 수 없어요.</p>
    </PageHead>
    <div className="page grid gap-[3px] pt-8 lg:grid-cols-2 lg:[&>:last-child]:col-span-2">

      <section className="h-full bg-panel p-5 sm:p-6">
        <h2 className="sign text-[1.6rem]">찾는 조건</h2>
        {set.length ? (
          <>
            <dl className="mt-2 grid grid-cols-[7.5rem_minmax(0,1fr)] gap-y-1.5">
              {set.map((f) => (
                <div key={f} className="contents">
                  <dt className="text-mute">{FIELD_LABEL[f]}</dt>
                  <dd className="font-semibold">{valueText(f, c)}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 text-[0.95rem] text-mute">조건은 이 기기에만 저장하고 서버에는 남기지 않아요.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href="/find" className="btn">
                이 조건으로 강좌 찾기
              </Link>
              <button className="btn-line" onClick={clearConditions}>
                조건 지우고 다시 고르기
              </button>
            </div>
          </>
        ) : (
          <p className="mt-2">
            아직 고른 조건이 없어요.{" "}
            <Link href="/find" className="link font-semibold">
              조건 고르기
            </Link>
          </p>
        )}
      </section>

      <section className="h-full bg-panel p-5 sm:p-6">
        <h2 className="sign text-[1.6rem]">남긴 문의</h2>
        {error ? <p role="alert" className="mt-2 font-semibold text-bad">{error}</p> : null}
        {inquiries.length ? (
          <ul className="mt-2 divide-y divide-hair">
            {inquiries.map((q) => (
              <li key={q.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 py-3">
                <div>
                  <Link href={`/f/${q.facility_id}`} className="link font-bold">
                    {q.facility}
                  </Link>
                  <p>{[q.course_name, q.message].filter(Boolean).join(", ") || "내용 없음"}</p>
                  <p className="text-[0.95rem] text-mute">시설에는 전달되지 않았어요. {dateText(q.expires_on)}에 번호와 함께 지워요.</p>
                </div>
                <button
                  className="btn-line self-start"
                  onClick={async () => {
                    try {
                      await call(`/inquiries/${q.id}`, "DELETE");
                      setInquiries(inquiries.filter((x) => x.id !== q.id));
                    } catch (e) {
                      setError(messageOf(e));
                    }
                  }}
                  aria-label={`${q.facility} 문의 지금 지우기`}
                >
                  지금 지우기
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2">남긴 문의가 없어요.</p>
        )}
      </section>

      <section className="h-full bg-panel p-5 sm:p-6">
        <h2 className="sign text-[1.6rem]">체력 기록</h2>
        {Object.keys(records).length ? (
          <dl className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] gap-y-1.5 tabular-nums">
            {Object.entries(records).map(([item, value]) => (
              <div key={item} className="contents">
                <dt>{item}</dt>
                <dd className="num text-right text-[1.4rem]">{value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="mt-2">
            아직 기록이 없어요.{" "}
            <Link href="/fitness" className="link font-semibold">
              체력 재보기
            </Link>
          </p>
        )}
      </section>
    </div>
    </>
  );
}
