"use client";

import Link from "next/link";
import { useState } from "react";
import { call, messageOf } from "@/lib/client";
import { dateText } from "@/lib/format";
import type { Inquiry } from "@/lib/types";

export default function InquiryForm({ facilityId, facility, courses }: { facilityId: string; facility: string; courses: string[] }) {
  const [saved, setSaved] = useState<Inquiry | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (saved) {
    return (
      <section className="rule" aria-live="polite">
        <h2 className="text-[1.1rem] font-extrabold">문의를 저장했어요</h2>
        <p className="mt-2">
          <b>{facility}에는 전달되지 않았어요.</b> 자리를 잡으려면 시설에 직접 연락해 주세요. 남긴 번호는 {dateText(saved.expires_on)}에 지워요.
        </p>
        <Link href="/me" className="btn-line mt-2 w-full">
          내 문의 보기와 지우기
        </Link>
      </section>
    );
  }
  return (
    <section className="rule">
      <h2 className="text-[1.1rem] font-extrabold">문의 남기기(시범 운영)</h2>
      <p className="mt-1 text-[0.95rem]">
        <b>예약이 아니고, 시설에 자동으로 전달되지 않아요.</b> 문의가 많은 시설부터 연결하려고 김코치 팀이 받아 두는 메모예요.
      </p>
      <details className="mt-2">
        <summary className="btn-line w-full list-none">문의 쓰기</summary>
        <form
          className="mt-3 space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            setBusy(true);
            setError("");
            try {
              setSaved(
                await call<Inquiry>("/inquiries", "POST", {
                  facility_id: facilityId,
                  course_name: form.get("course") ?? "",
                  phone: form.get("phone"),
                  message: form.get("message"),
                  agreed: form.get("agreed") === "on",
                }),
              );
            } catch (err) {
              setError(messageOf(err));
            } finally {
              setBusy(false);
            }
          }}
        >
          {courses.length ? (
            <label className="block">
              <span className="mb-1 block font-semibold">궁금한 강좌</span>
              <select name="course" className="field">
                <option value="">정하지 않음</option>
                {courses.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="block">
            <span className="mb-1 block font-semibold">전화번호</span>
            <input name="phone" type="tel" inputMode="tel" autoComplete="tel" required maxLength={20} placeholder="010-1234-5678" className="field" aria-describedby="phone-help" />
          </label>
          <p id="phone-help" className="text-[0.9rem] text-mute">
            번호는 화면에 다시 보여주지 않고 30일 뒤 지워요. 지금 바로 지울 수도 있어요.
          </p>
          <label className="block">
            <span className="mb-1 block font-semibold">물어볼 내용</span>
            <textarea name="message" maxLength={300} rows={3} className="field" />
          </label>
          <label className="flex items-start gap-2">
            <input name="agreed" type="checkbox" required className="mt-1.5 size-[1.1rem] accent-[var(--ink)]" />
            <span>문의 확인을 위해 전화번호를 30일 동안 보관하는 데 동의해요. (필수)</span>
          </label>
          {error ? (
            <p role="alert" className="font-semibold text-bad">
              {error}
            </p>
          ) : null}
          <button className="btn w-full" disabled={busy}>
            {busy ? "저장하는 중" : "문의 저장하기"}
          </button>
        </form>
      </details>
    </section>
  );
}
