"use client";

import { useRef } from "react";

/** 레인 시간표를 좌우로 넘기는 틀. at은 시간대마다 넘어갈 위치(rem) */
export default function LaneScroller({ at, children }: { at: [string, number][]; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const jump = (rem: number) => {
    const size = parseFloat(getComputedStyle(document.documentElement).fontSize);
    box.current?.scrollTo({ left: rem * size, behavior: "instant" });
  };
  return (
    <>
      {at.length > 1 ? (
        <p className="mb-1 flex items-center gap-2">
          <span className="mr-1">시간대로 넘기기</span>
          {at.map(([name, rem]) => (
            <button key={name} className="btn-line min-h-10 px-3" onClick={() => jump(rem)}>
              {name}
            </button>
          ))}
        </p>
      ) : null}
      <div ref={box} role="region" aria-label="레인 시간표. 좌우로 넘길 수 있어요" tabIndex={0} className="overflow-x-auto pb-3">
        {children}
      </div>
    </>
  );
}
