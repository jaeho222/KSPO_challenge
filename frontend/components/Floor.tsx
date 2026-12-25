import Image from "next/image";
import { floorOf } from "@/lib/floors";

export const floorVars = (sport: string) => {
  const f = floorOf(sport);
  return { "--floor": f.bg, "--on-floor": f.on } as React.CSSProperties;
};

/** 위에서 본 코트 선. 사진이 없는 종목과 화면 머리의 바닥에 쓴다. */
export function CourtArt({ sport, className = "", draw = false, fit = "slice" }: { sport: string; className?: string; draw?: boolean; fit?: "slice" | "meet" }) {
  const f = floorOf(sport);
  return (
    <svg viewBox="0 0 120 90" preserveAspectRatio={`xMidYMid ${fit}`} className={`art ${draw ? "draw" : "lines"} ${className}`} aria-hidden="true">
      {f.extra ? <path d={f.extra} strokeWidth="1.6" stroke={f.on === "#ffffff" ? "var(--yellow)" : "currentColor"} pathLength={1} /> : null}
      <path d={f.art} strokeWidth="1.6" pathLength={1} />
    </svg>
  );
}

/** 종목 바닥 한 칸. 사진이 있으면 사진, 없으면 바닥색과 코트 선. 뜻은 옆의 종목 이름이 전하므로 장식으로 둔다.
 *  시설 이름 옆에서는 linesOnly 를 쓴다. AI 사진이 그 시설의 사진으로 보이면 안 된다. */
export function FloorTile({ sport, sizes, className = "", linesOnly = false }: { sport: string; sizes?: string; className?: string; linesOnly?: boolean }) {
  const f = floorOf(sport);
  return (
    <span className={`floor relative block overflow-hidden ${className}`} style={floorVars(sport)} aria-hidden="true">
      <CourtArt sport={sport} className="absolute inset-0 size-full" />
      {f.photo && !linesOnly ? <Image src={`/floors/${f.photo}.webp`} alt="" fill sizes={sizes} className="photo object-cover" style={{ objectPosition: f.focus }} /> : null}
    </span>
  );
}
