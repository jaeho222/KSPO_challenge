import { daysText, hoursText, won } from "@/lib/format";
import type { Course } from "@/lib/types";

export default function CourseLine({ course: c, detail = false }: { course: Course; detail?: boolean }) {
  const tags = [c.sport, c.level, c.audience.length ? `${c.audience.join("·")} 대상` : null].filter(Boolean).join(", ");
  return (
    <li id={detail ? `c${c.id}` : undefined} className="scroll-mt-4 py-2.5 target:bg-point-soft">
      <div className="grid gap-x-4 sm:grid-cols-[minmax(0,1fr)_auto]">
        <p>
          <span className="font-bold">{c.name}</span>
          <span className="block text-[0.9rem] text-mute">{tags}</span>
        </p>
        <p className="text-[0.95rem] tabular-nums sm:text-right">
          <span>
            {daysText(c.days)} {hoursText(c)}
          </span>
          <span className="ml-2 font-bold sm:ml-0 sm:block">{won(c.price)}</span>
        </p>
      </div>
      {detail && c.disability_types.length ? (
        <p className="mt-1 text-[0.9rem]">받는 장애 유형: {c.disability_types.join(", ")}</p>
      ) : null}
      {detail && c.description ? (
        <details className="mt-1">
          <summary className="btn-text">시설이 쓴 설명 보기</summary>
          <p className="whitespace-pre-line border-l-2 border-line pl-3 text-[0.95rem]">{c.description}</p>
        </details>
      ) : null}
    </li>
  );
}
