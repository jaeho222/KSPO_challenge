import Link from "next/link";
import { FloorTile, floorVars } from "./Floor";
import { shortSport } from "@/lib/floors";

// 여러 종목의 바닥을 한 장으로 이어 붙인다. 넓이는 6칸 × 4줄에 빈틈없이 맞는다.
const TILES: [string, string][] = [
  ["수영", "col-span-2 row-span-2"],
  ["태권도", "col-span-2"],
  ["농구", "col-span-2 row-span-2"],
  ["배드민턴", ""],
  ["요가", ""],
  ["헬스", ""],
  ["축구(풋살)", "col-span-2 md:row-span-2"],
  ["필라테스", ""],
  ["댄스(줌바 등)", "col-span-2"],
  ["복싱", ""],
  ["탁구", ""],
  ["테니스", "col-span-2"],
];

export default function FloorMosaic({ counts, sportLink, chosen }: { counts: Map<string, number>; sportLink: (sport: string) => string; chosen?: string }) {
  const rest = [...counts.keys()].filter((s) => !TILES.some(([t]) => t === s));
  const cols = Math.ceil(rest.length / Math.ceil(rest.length / 6));
  return (
    <div className="bg-white [[data-theme=contrast]_&]:bg-black">
      <ul className="grid auto-rows-[8.5rem] grid-flow-dense grid-cols-2 gap-[3px] sm:auto-rows-[9.5rem] md:grid-cols-6">
        {TILES.map(([sport, span]) => (
          <Tile key={sport} sport={sport} span={span} n={counts.get(sport) ?? 0} href={sportLink(sport)} on={chosen === sport} />
        ))}
      </ul>
      {rest.length ? (
        <ul className="mt-[3px] flex flex-wrap gap-[3px]" style={{ "--cols": cols } as React.CSSProperties}>
          {rest.map((sport) => (
            <Tile key={sport} sport={sport} span="h-[6.5rem] basis-[40%] grow md:basis-[calc(100%/var(--cols)-3px)]" n={counts.get(sport) ?? 0} href={sportLink(sport)} on={chosen === sport} />
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function Tile({ sport, span, n, href, on }: { sport: string; span: string; n: number; href: string; on: boolean }) {
  return (
    <li className={`group relative ${span}`}>
      <FloorTile sport={sport} sizes={span ? "(min-width: 768px) 33vw, 100vw" : "(min-width: 768px) 17vw, 50vw"} className="size-full" />
      <Link
        href={href}
        aria-current={on ? "true" : undefined}
        className="absolute inset-0 flex items-end focus-visible:-outline-offset-4 focus-visible:outline-white group-hover:outline-[4px] group-hover:-outline-offset-[4px] group-hover:outline-white"
      >
        <span className="floor flex items-baseline gap-2 px-3 py-1.5" style={floorVars(sport)}>
          <span className="sign text-[1.35rem]">{shortSport(sport)}</span>
          <span className="text-[0.95rem]">{n ? `${n}개` : "수업 없음"}</span>
        </span>
      </Link>
    </li>
  );
}
