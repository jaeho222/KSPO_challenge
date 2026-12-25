"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { setDraft } from "@/lib/store";

/** 말로 찾기. 문장에는 몸 상태가 담길 수 있어 주소에 싣지 않고 다음 화면으로 넘긴다. */
export default function SentenceForm({ busy, onSend }: { busy?: boolean; onSend?: (text: string) => void }) {
  const router = useRouter();
  const [text, setText] = useState("");
  return (
    <form
      className="no-print"
      onSubmit={(e) => {
        e.preventDefault();
        const value = text.trim();
        if (value.length < 2) return;
        if (onSend) return onSend(value);
        setDraft(value);
        router.push("/find");
      }}
    >
      <label htmlFor="sentence" className="sign mb-1.5 block text-[1.35rem]">
        누가, 언제, 어디서 할지 말하듯 적어 주세요
      </label>
      <div className="flex flex-col gap-2 sm:flex-row sm:gap-0">
        <input
          id="sentence"
          className="field sm:flex-1"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={200}
          autoComplete="off"
          placeholder="무릎이 안 좋은 60대 어머니가 평일 오전에 다닐 곳"
          aria-describedby="sentence-help"
        />
        <button className="btn" disabled={busy}>
          {busy ? "읽는 중" : "조건으로 바꾸기"}
        </button>
      </div>
      <p id="sentence-help" className="mt-1 text-[0.95rem] text-mute">
        이름이나 전화번호는 적지 마세요. 읽은 조건은 다음에 보여드리고, 직접 고칠 수 있어요.
      </p>
    </form>
  );
}
