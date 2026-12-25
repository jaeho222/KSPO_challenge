"use client";

import { useState } from "react";

/** 공단 영상 서버는 http만 지원한다. https 화면에서는 브라우저가 막을 수 있어 새 창 링크로 바꿔 보여준다. */
export default function Clip({ url, title, label = "영상 보기" }: { url: string; title: string; label?: string }) {
  const [state, setState] = useState<"closed" | "open" | "failed">("closed");
  if (state === "closed") {
    return (
      <button className="btn-line" onClick={() => setState("open")} aria-label={`${title} ${label}`}>
        {label}
      </button>
    );
  }
  if (state === "failed") {
    return (
      <p>
        여기서는 영상을 재생하지 못했어요.{" "}
        <a href={url} target="_blank" rel="noreferrer" className="link font-semibold">
          새 창에서 열기
        </a>
      </p>
    );
  }
  return (
    <div className="space-y-1">
      <video controls autoPlay className="w-full bg-black" onError={() => setState("failed")} aria-label={title}>
        <source src={url} type="video/mp4" onError={() => setState("failed")} />
      </video>
      <button className="btn-text" onClick={() => setState("closed")}>
        영상 닫기
      </button>
    </div>
  );
}
