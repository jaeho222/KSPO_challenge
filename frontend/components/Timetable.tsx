import Link from "next/link";
import { hm, minutes, won } from "@/lib/format";
import type { Board } from "@/lib/types";

type Class = Board["classes"][number];
const FIRST = 30;

/** 체육관 벽의 시간표처럼 시작 시각별로 묶는다. 오늘이면 끝난 수업은 접어 두고 "지금" 줄부터 보여준다. */
export default function Timetable({ classes, nowMinute, region }: { classes: Class[]; nowMinute: number | null; region: string }) {
  if (!classes.length) {
    return (
      <div className="mt-5 border-y-2 border-ink py-8">
        <p className="text-[1.1rem] font-bold">이 요일에는 시간이 정해진 수업이 없어요.</p>
        <p className="mt-1">
          다른 요일을 누르거나,{" "}
          <Link href="/find" className="link font-semibold">
            {region} 시설 모두 보기
          </Link>
          에서 찾아보세요.
        </p>
      </div>
    );
  }
  const over = nowMinute === null ? [] : classes.filter((c) => minutes(c.end_time) <= nowMinute);
  const rest = nowMinute === null ? classes : classes.filter((c) => minutes(c.end_time) > nowMinute);
  return (
    <div className="mt-4">
      {over.length ? (
        <details className="mb-2">
          <summary className="btn-text">오늘 이미 끝난 수업 {over.length}개 보기</summary>
          <Rows classes={over} />
        </details>
      ) : null}
      {nowMinute !== null ? (
        <p className="flex items-center gap-3 font-extrabold">
          <span className="bg-point px-2 py-0.5 text-on-point tabular-nums">
            지금 {String(Math.floor(nowMinute / 60)).padStart(2, "0")}:{String(nowMinute % 60).padStart(2, "0")}
          </span>
          <span className="stripes h-1.5 flex-1" aria-hidden="true" />
        </p>
      ) : null}
      {rest.length ? (
        <Rows classes={rest.slice(0, FIRST)} />
      ) : (
        <p className="border-b border-line py-6 font-semibold">오늘 수업은 모두 끝났어요. 내일 요일을 눌러 보세요.</p>
      )}
      {rest.length > FIRST ? (
        <details>
          <summary className="btn-line mt-3 w-full list-none">{rest.length - FIRST}개 더 보기</summary>
          <Rows classes={rest.slice(FIRST)} />
        </details>
      ) : null}
    </div>
  );
}

function Rows({ classes }: { classes: Class[] }) {
  const groups: [string, Class[]][] = [];
  for (const c of classes) {
    const start = hm(c.start_time);
    if (groups.at(-1)?.[0] === start) groups.at(-1)![1].push(c);
    else groups.push([start, [c]]);
  }
  return (
    <ol>
      {groups.map(([start, list]) => (
        <li key={start} className="grid grid-cols-[3.6rem_minmax(0,1fr)] border-b border-ink sm:grid-cols-[4.6rem_minmax(0,1fr)]">
          <p className="pt-2.5 text-[1.15rem] font-extrabold leading-tight tabular-nums sm:text-[1.3rem]">
            {start}
            <span className="sr-only"> 시작</span>
          </p>
          <ul className="divide-y divide-hair">
            {list.map((c) => (
              <li key={c.course_id} className="grid gap-x-4 py-2.5 sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_7.2rem]">
                <p>
                  <Link href={`/f/${c.facility_id}#c${c.course_id}`} className="text-[1.05rem] font-bold underline decoration-transparent underline-offset-4 hover:decoration-ink">
                    {c.name}
                  </Link>
                  <span className="block text-[0.9rem] text-mute">
                    {c.sport}
                    {c.audience.length ? `, ${c.audience.join("·")} 대상` : ""}
                  </span>
                </p>
                <p className="text-[0.95rem]">{c.facility}</p>
                <p className="text-[0.95rem] tabular-nums sm:text-right">
                  <span className="font-bold">{won(c.price)}</span>
                  <span className="text-mute sm:block">
                    <span className="sm:hidden">, </span>
                    {hm(c.end_time)}까지
                  </span>
                </p>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}
