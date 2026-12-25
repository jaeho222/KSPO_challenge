"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { call, messageOf } from "@/lib/client";
import { SPORTS } from "@/lib/conditions";
import type { Meetup } from "@/lib/types";

export default function MeetupForm({ region }: { region: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <details>
      <summary className="btn list-none">모임 만들기</summary>
      <form
        className="mt-4 grid gap-4 border border-line p-4 sm:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          setBusy(true);
          setError("");
          try {
            const made = await call<Meetup>("/meetups", "POST", {
              region,
              sport: f.get("sport"),
              title: f.get("title"),
              message: f.get("message"),
              nickname: f.get("nickname"),
              capacity: Number(f.get("capacity")) || null,
            });
            router.push(`/meetups/${made.id}`);
          } catch (err) {
            setError(messageOf(err));
            setBusy(false);
          }
        }}
      >
        <label className="block sm:col-span-2">
          <span className="mb-1 block font-bold">모임 이름</span>
          <input name="title" required maxLength={60} className="field" placeholder="토요일 아침 중랑천 걷기" />
        </label>
        <label className="block">
          <span className="mb-1 block font-bold">종목</span>
          <select name="sport" className="field">
            {SPORTS.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block font-bold">정원 (나를 포함해서)</span>
          <input name="capacity" type="number" min={2} max={999} className="field" placeholder="비우면 제한 없음" />
        </label>
        <label className="block sm:col-span-2">
          <span className="mb-1 block font-bold">언제, 어디서, 어떻게 하는지</span>
          <textarea name="message" rows={3} maxLength={500} className="field" />
        </label>
        <label className="block">
          <span className="mb-1 block font-bold">별명</span>
          <input name="nickname" required maxLength={20} className="field" autoComplete="nickname" />
        </label>
        <div className="flex items-end">
          <button className="btn w-full" disabled={busy}>
            {busy ? "만드는 중" : `${region}에 모임 올리기`}
          </button>
        </div>
        {error ? (
          <p role="alert" className="font-semibold text-bad sm:col-span-2">
            {error}
          </p>
        ) : null}
      </form>
    </details>
  );
}
