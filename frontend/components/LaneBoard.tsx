import Link from "next/link";
import { FloorTile, floorVars } from "./Floor";
import LaneScroller from "./LaneScroller";
import { hm, minutes, won } from "@/lib/format";
import { shortSport } from "@/lib/floors";
import { axis, toLanes, type Class } from "@/lib/lanes";

const HOUR = 6.1;
const ROW = 4.6;

/** 수영장 레인처럼 종목을 가로로 놓고 시간축을 따라 수업을 둔다. 넓은 화면에서만 쓴다. */
export default function LaneBoard({ classes, nowMinute, sportLink }: { classes: Class[]; nowMinute: number | null; sportLink: (sport: string) => string }) {
  const one = new Set(classes.map((c) => c.sport)).size === 1;
  const lanes = toLanes(classes, 6, one ? [8] : [3, 2]);
  const [from, to] = axis(classes, nowMinute);
  const hours = Array.from({ length: to - from }, (_, i) => from + i);
  const x = (minute: number) => (Math.max(minute, from * 60) / 60 - from) * HOUR;
  const jumps = ([["오전", from], ["오후", 12], ["저녁", 18]] as [string, number][])
    .filter(([name, h]) => (name === "오전" ? from < 12 : h >= from && h < to))
    .map(([name, h]): [string, number] => [name, (h - from) * HOUR]);
  return (
    <LaneScroller at={jumps}>
      <div className="relative" style={{ width: `${13 + hours.length * HOUR}rem` }}>
        <div className="flex h-9 items-end" aria-hidden="true">
          <span className="sticky left-0 z-20 h-full w-[13rem] shrink-0 bg-paper" />
          {hours.map((h) => (
            <span key={h} className="num shrink-0 border-l-2 border-line pb-2 pl-1.5 text-[1.05rem] text-mute" style={{ width: `${HOUR}rem` }}>
              {h}시
            </span>
          ))}
        </div>
        <ul className="space-y-[3px]">
          {lanes.map((lane) => (
            <li key={lane.sport} className="floor flex" style={{ ...floorVars(lane.sport), height: `${lane.rows.length * ROW}rem` }}>
              <div className="floor sticky left-0 z-10 flex w-[13rem] shrink-0" style={floorVars(lane.sport)}>
                <FloorTile sport={lane.sport} sizes="100px" className="w-[5rem] shrink-0" />
                <p className="flex min-w-0 flex-1 flex-col justify-center px-2.5">
                  <Link href={sportLink(lane.sport)} scroll={false} className="sign text-[1.3rem] underline decoration-transparent underline-offset-4 hover:decoration-current">
                    {shortSport(lane.sport)}
                  </Link>
                  <span className="text-[0.95rem] leading-tight">
                    수업 {lane.total}개
                    {lane.hidden ? <span className="block">눌러서 모두 보기</span> : null}
                  </span>
                </p>
              </div>
              <div className="relative flex-1">
                {lane.rows.map((row, r) => (
                  <ul key={r} className={`absolute inset-x-0 ${r ? "border-t-2 border-dashed border-current" : ""}`} style={{ top: `${r * ROW}rem`, height: `${ROW}rem` }}>
                    {row.map((c) => {
                      const left = x(minutes(c.start_time));
                      return (
                        <li key={c.course_id} className="absolute inset-y-1.5" style={{ left: `${left}rem`, width: `${Math.max(x(minutes(c.end_time)) - left - 0.2, 4.6)}rem` }}>
                          <Link
                            href={`/f/${c.facility_id}#c${c.course_id}`}
                            className="block h-full overflow-hidden bg-paper px-2 pt-1.5 text-ink hover:bg-solid hover:text-on-solid"
                            title={`${c.name}, ${c.facility}, ${won(c.price)}`}
                          >
                            <span className="num block text-[1.4rem]">{hm(c.start_time)}</span>
                            <span className="block truncate text-[0.9rem] leading-snug">{c.name}</span>
                            <span className="sr-only">
                              , {hm(c.end_time)}까지, {c.facility}, {won(c.price)}
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                ))}
              </div>
            </li>
          ))}
        </ul>
        {nowMinute !== null && nowMinute >= from * 60 ? (
          <div className="pointer-events-none absolute bottom-0 top-0 w-[3px] bg-yellow" style={{ left: `${13 + x(nowMinute)}rem` }} aria-hidden="true">
            <span className="num absolute left-0 top-0 whitespace-nowrap bg-yellow px-1.5 py-1 text-[1.05rem] text-[#15171a] [[data-theme=contrast]_&]:text-black">지금</span>
          </div>
        ) : null}
      </div>
    </LaneScroller>
  );
}
