import Link from "next/link";
import { FloorTile } from "./Floor";
import { hm, won } from "@/lib/format";
import { shortSport } from "@/lib/floors";
import type { Class } from "@/lib/lanes";

/** 시간순 목록. 시각이 가장 크고, 왼쪽의 바닥이 종목을 알린다. */
export default function ClassList({ classes, first }: { classes: Class[]; first: number }) {
  return (
    <>
      <Rows classes={classes.slice(0, first)} />
      {classes.length > first ? (
        <details>
          <summary className="btn-line mt-4 w-full list-none">{classes.length - first}개 더 보기</summary>
          <Rows classes={classes.slice(first)} />
        </details>
      ) : null}
    </>
  );
}

function Rows({ classes }: { classes: Class[] }) {
  return (
    <ol className="space-y-[3px]">
      {classes.map((c) => (
        <li key={c.course_id} className="relative grid grid-cols-[4.6rem_minmax(0,1fr)] bg-panel hover:outline-[3px] hover:-outline-offset-[3px] hover:outline-ink sm:grid-cols-[6rem_minmax(0,1fr)]">
          <FloorTile sport={c.sport} sizes="110px" className="min-h-[5.6rem]" />
          <div className="grid content-center gap-x-5 px-3 py-2.5 sm:grid-cols-[8.5rem_minmax(0,1fr)_auto] sm:items-center">
            <p className="num text-[2rem]">
              {hm(c.start_time)}
              <span className="ml-1.5 text-[1.1rem] text-mute">~{hm(c.end_time)}</span>
            </p>
            <p className="min-w-0">
              <Link href={`/f/${c.facility_id}#c${c.course_id}`} className="text-[1.1rem] font-bold leading-snug after:absolute after:inset-0">
                {c.name}
              </Link>
              <span className="block text-[0.95rem] text-mute">
                {c.facility}
                {c.audience.length ? `, ${c.audience.join("·")} 대상` : ""}
              </span>
            </p>
            <p className="flex items-baseline justify-between gap-3 sm:block sm:text-right">
              <span className="font-bold">{shortSport(c.sport)}</span>
              <span className="num text-[1.2rem] sm:mt-1 sm:block">{won(c.price)}</span>
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
