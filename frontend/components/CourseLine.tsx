import { daysText, hm, hoursText, minutes, won } from "@/lib/format";
import type { Course } from "@/lib/types";

/** 시각을 가장 크게. 세 시간이 넘으면 수업이 아니라 여는 시간이라고 적는다. */
export default function CourseLine({ course: c, detail = false }: { course: Course; detail?: boolean }) {
  const known = c.time_ok && c.start_time && c.end_time;
  const long = known && minutes(c.end_time!) - minutes(c.start_time!) > 180;
  return (
    <li id={detail ? `c${c.id}` : undefined} className="scroll-mt-4 border-b-2 border-hair py-3 last:border-b-0 target:bg-panel target:outline-[3px] target:outline-track">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 sm:grid-cols-[9.5rem_minmax(0,1fr)_auto] sm:items-center">
        <p className="col-span-2 sm:col-span-1">
          {known && !long ? (
            <span className="num text-[1.75rem]">
              {hm(c.start_time!)}
              <span className="ml-1.5 text-[1.05rem] text-mute">~{hm(c.end_time!)}</span>
            </span>
          ) : (
            <span className="num text-[1.2rem]">{hoursText(c)}</span>
          )}
          <span className="ml-2 font-bold sm:ml-0 sm:block">
            {daysText(c.days)}
            {long ? <span className="font-normal text-mute"> 여는 시간</span> : null}
          </span>
        </p>
        <p className="min-w-0">
          <span className="text-[1.05rem] font-bold">{c.name}</span>
          <span className="block text-[0.95rem] text-mute">
            {[c.sport, c.level, c.audience.length ? `${c.audience.join("·")} 대상` : null].filter(Boolean).join(", ")}
          </span>
        </p>
        <p className="num self-center text-right text-[1.25rem]">{won(c.price)}</p>
      </div>
      {detail && c.disability_types.length ? <p className="mt-1 text-[0.95rem]">받는 장애 유형: {c.disability_types.join(", ")}</p> : null}
      {detail && c.description ? (
        <details className="mt-1">
          <summary className="btn-text">시설이 쓴 설명 보기</summary>
          <p className="whitespace-pre-line bg-panel px-4 py-3">{c.description}</p>
        </details>
      ) : null}
    </li>
  );
}
