"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { call, messageOf } from "@/lib/client";
import { dateText, josa } from "@/lib/format";
import type { Meetup, MeetupComment } from "@/lib/types";

export default function MeetupRoom({ first, firstComments }: { first: Meetup; firstComments: MeetupComment[] }) {
  const router = useRouter();
  const [m, setM] = useState(first);
  const [comments, setComments] = useState(firstComments);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const base = `/meetups/${m.id}`;
  const full = m.capacity !== null && m.members >= m.capacity;

  async function act(run: () => Promise<void>, done = "") {
    setBusy(true);
    setError("");
    setNote("");
    try {
      await run();
      setNote(done);
    } catch (e) {
      setError(messageOf(e));
      // 정원이 방금 찼을 수 있으니 지금 인원을 다시 받는다.
      call<Meetup>(base).then(setM).catch(() => {});
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page max-w-3xl pt-5">
      <Link href={`/meetups?region=${encodeURIComponent(m.region)}`} className="btn-text">
        {m.region} 모임 목록
      </Link>
      {editing ? (
        <form
          className="mt-2 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            act(async () => {
              setM(await call<Meetup>(base, "PATCH", { title: f.get("title"), message: f.get("message") }));
              setEditing(false);
            }, "고쳤어요.");
          }}
        >
          <label className="block">
            <span className="mb-1 block font-bold">모임 이름</span>
            <input name="title" defaultValue={m.title} required maxLength={60} className="field" />
          </label>
          <label className="block">
            <span className="mb-1 block font-bold">언제, 어디서, 어떻게 하는지</span>
            <textarea name="message" defaultValue={m.message} rows={4} maxLength={500} className="field" />
          </label>
          <div className="flex gap-2">
            <button className="btn" disabled={busy}>
              고친 내용 저장
            </button>
            <button type="button" className="btn-line" onClick={() => setEditing(false)}>
              그만두기
            </button>
          </div>
        </form>
      ) : (
        <>
          <h1 className="mt-1 text-[1.7rem] font-extrabold leading-tight">{m.title}</h1>
          <p className="mt-1 text-mute">
            {m.sport}, {josa(m.nickname, "이", "가")} {dateText(m.created_at)}에 만들었어요
          </p>
          {m.message ? <p className="mt-4 whitespace-pre-line text-[1.05rem]">{m.message}</p> : null}
        </>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-3 border-y-2 border-ink py-4">
        <p className="mr-auto text-[1.15rem] font-extrabold tabular-nums">
          {m.capacity ? `${m.capacity}명 중 ${m.members}명 모였어요` : `${m.members}명 모였어요`}
        </p>
        {m.mine ? (
          <>
            {!editing ? (
              <button className="btn-line" onClick={() => setEditing(true)}>
                고치기
              </button>
            ) : null}
            <button
              className="btn-line"
              disabled={busy}
              onClick={() =>
                confirm("모임과 댓글을 모두 지울까요? 되돌릴 수 없어요.") &&
                act(async () => {
                  await call(base, "DELETE");
                  router.push(`/meetups?region=${encodeURIComponent(m.region)}`);
                  router.refresh();
                })
              }
            >
              모임 지우기
            </button>
          </>
        ) : m.joined ? (
          <button className="btn-line" disabled={busy} onClick={() => act(async () => setM(await call<Meetup>(`${base}/join`, "DELETE")), "모임에서 빠졌어요.")}>
            모임에서 빠지기
          </button>
        ) : (
          <button className="btn" disabled={busy || full} onClick={() => act(async () => setM(await call<Meetup>(`${base}/join`, "POST")), "참여했어요. 약속은 댓글로 정해 주세요.")}>
            {full ? "정원이 찼어요" : "참여하기"}
          </button>
        )}
      </div>
      <p role="status" className="mt-2 font-semibold">
        {note}
      </p>
      {error ? (
        <p role="alert" className="mt-2 font-semibold text-bad">
          {error}
        </p>
      ) : null}

      <section aria-labelledby="comments" className="mt-6">
        <h2 id="comments" className="text-[1.2rem] font-extrabold">
          댓글 {comments.length ? `${comments.length}개` : ""}
        </h2>
        {comments.length ? (
          <ul className="mt-2 divide-y divide-hair border-y border-line">
            {comments.map((c) => (
              <li key={c.id} className="py-2.5">
                <p className="text-[0.9rem] text-mute">
                  <b className="text-ink">{c.nickname}</b> {dateText(c.created_at)}
                </p>
                <p>{c.message}</p>
                {c.mine ? (
                  <button
                    className="btn-text"
                    disabled={busy}
                    onClick={() =>
                      act(async () => {
                        await call(`/comments/${c.id}`, "DELETE");
                        setComments(comments.filter((x) => x.id !== c.id));
                      }, "댓글을 지웠어요.")
                    }
                  >
                    내 댓글 지우기
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-mute">아직 댓글이 없어요. 궁금한 것을 물어보세요.</p>
        )}
        <form
          className="mt-4 grid gap-2 sm:grid-cols-[9rem_1fr_auto] sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const f = new FormData(form);
            act(async () => {
              const made = await call<MeetupComment>(`${base}/comments`, "POST", { nickname: f.get("nickname"), message: f.get("message") });
              setComments([...comments, made]);
              (form.elements.namedItem("message") as HTMLInputElement).value = "";
            }, "댓글을 올렸어요.");
          }}
        >
          <label className="block">
            <span className="mb-1 block text-[0.9rem] font-bold">별명</span>
            <input name="nickname" required maxLength={20} className="field" autoComplete="nickname" />
          </label>
          <label className="block">
            <span className="mb-1 block text-[0.9rem] font-bold">댓글</span>
            <input name="message" required maxLength={300} className="field" />
          </label>
          <button className="btn-line" disabled={busy}>
            댓글 올리기
          </button>
        </form>
      </section>
    </div>
  );
}
