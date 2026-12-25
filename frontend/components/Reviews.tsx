"use client";

import { useRef, useState } from "react";
import { call, messageOf } from "@/lib/client";
import { dateText } from "@/lib/format";
import type { Reviews as Data } from "@/lib/types";

const TAGS = ["휠체어 진입 가능", "경사로 있음", "엘리베이터 있음", "장애인 화장실 있음"];
const SCORES = [
  [5, "아주 좋아요"],
  [4, "좋아요"],
  [3, "보통이에요"],
  [2, "아쉬워요"],
  [1, "별로예요"],
] as const;

export default function Reviews({ facilityId, initial }: { facilityId: string; initial: Data | null }) {
  const [data, setData] = useState(initial);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState(false);
  const box = useRef<HTMLDetailsElement>(null);
  const path = `/facilities/${facilityId}/reviews`;
  const reload = async () => setData(await call<Data>(path));

  async function act(run: () => Promise<unknown>, done: string) {
    setError("");
    setBusy(true);
    try {
      await run();
      await reload();
      setNote(done);
      return true;
    } catch (e) {
      setError(messageOf(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="reviews">
      <h2 id="reviews" className="text-[1.3rem] font-extrabold">
        이용 후기 {data?.count ? `${data.count}개` : ""}
      </h2>
      {data?.average ? <p className="mt-1">5점 만점에 평균 {data.average.toFixed(1)}점</p> : null}
      <p role="status" className="font-semibold">
        {note}
      </p>
      {error ? (
        <p role="alert" className="mt-2 font-semibold text-bad">
          {error}
        </p>
      ) : null}
      {data?.items.length ? (
        <ul className="mt-3 divide-y divide-hair border-y border-ink">
          {data.items.map((r) => (
            <li key={r.id} className="py-3">
              <p>
                <b>
                  {r.rating}점, {SCORES.find(([n]) => n === r.rating)?.[1]}
                </b>{" "}
                <span className="text-[0.9rem] text-mute">{dateText(r.created_at)}</span>
              </p>
              {r.text ? <p className="mt-1 whitespace-pre-line">{r.text}</p> : null}
              {r.tags.length ? <p className="mt-1 text-[0.95rem]">접근성: {r.tags.join(", ")}</p> : null}
              {r.photo_alt ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/reviews/${r.id}/photo`} alt={r.photo_alt} loading="lazy" className="mt-2 max-h-80 max-w-full" />
              ) : null}
              {r.mine ? (
                <button className="btn-text" disabled={busy} onClick={() => confirm("내 후기를 지울까요? 되돌릴 수 없어요.") && act(() => call(`/reviews/${r.id}`, "DELETE"), "후기를 지웠어요.")}>
                  내 후기 지우기
                </button>
              ) : r.reported ? (
                <p className="text-[0.9rem] text-mute">신고한 후기예요</p>
              ) : (
                <button className="btn-text" disabled={busy} onClick={() => confirm("욕설, 광고, 사생활이 담긴 후기인가요? 신고할게요.") && act(() => call(`/reviews/${r.id}/report`, "POST"), "신고를 받았어요.")}>
                  이 후기 신고하기
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2">아직 후기가 없어요. 다녀오셨다면 입구에 턱이 있는지만 알려주셔도 큰 도움이 돼요.</p>
      )}

      {data?.items.some((r) => r.mine) ? null : (
        <details ref={box} className="mt-3">
          <summary className="btn-line list-none">후기 쓰기</summary>
          <form
            className="mt-3 space-y-4 border border-line p-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              if (!(form.get("photo") as File)?.size) form.delete("photo");
              await act(() => call(path, "POST", form), "후기를 올렸어요.");
            }}
          >
            <fieldset>
              <legend className="mb-1.5 font-bold">어땠나요? (필수)</legend>
              <div className="flex flex-wrap gap-2">
                {SCORES.map(([n, label]) => (
                  <label key={n} className="pick">
                    <input type="radio" name="rating" value={n} required />
                    {n}점 {label}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="mb-1.5 font-bold">직접 본 것만 골라 주세요</legend>
              <div className="flex flex-wrap gap-2">
                {TAGS.map((t) => (
                  <label key={t} className="pick">
                    <input type="checkbox" name="tags" value={t} />
                    {t}
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="block">
              <span className="mb-1 block font-bold">한마디</span>
              <textarea name="text" rows={3} maxLength={1000} className="field" />
            </label>
            <label className="block">
              <span className="mb-1 block font-bold">사진</span>
              <input name="photo" type="file" accept="image/jpeg,image/png,image/webp" className="field" onChange={(e) => setPhoto(Boolean(e.target.files?.length))} />
              <span className="mt-1 block text-[0.9rem] text-mute">5MB까지 올릴 수 있어요. 사진에 담긴 촬영 위치는 지우고 저장해요.</span>
            </label>
            {photo ? (
              <label className="block">
                <span className="mb-1 block font-bold">사진 설명 (필수)</span>
                <input name="photo_alt" required maxLength={100} placeholder="입구에 있는 경사로" className="field" />
                <span className="mt-1 block text-[0.9rem] text-mute">화면을 볼 수 없는 분에게 읽어드려요.</span>
              </label>
            ) : null}
            <button className="btn" disabled={busy}>
              {busy ? "올리는 중" : "후기 올리기"}
            </button>
          </form>
        </details>
      )}
    </section>
  );
}
