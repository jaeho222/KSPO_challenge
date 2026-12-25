import Link from "next/link";
import CourseLine from "./CourseLine";
import type { Match } from "@/lib/types";

export default function MatchList({ items }: { items: Match[] }) {
  return (
    <ol className="mt-4 border-t-2 border-ink">
      {items.map(({ facility: f, courses, course_count, reasons, cautions }) => (
        <li key={f.id} className="grid gap-x-6 gap-y-2 border-b border-ink py-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
          <div>
            <h3 className="text-[1.15rem] font-extrabold leading-snug">
              <Link href={`/f/${f.id}`} className="underline decoration-transparent underline-offset-4 hover:decoration-ink">
                {f.name}
              </Link>
            </h3>
            <p className="text-[0.9rem] text-mute">{f.address}</p>
            {f.phone ? (
              <p className="mt-1">
                <a href={`tel:${f.phone}`} className="link font-semibold tabular-nums" aria-label={`${f.name}에 전화 걸기 ${f.phone}`}>
                  {f.phone}
                </a>
              </p>
            ) : (
              <p className="mt-1 text-[0.9rem] text-mute">전화번호가 데이터에 없어요</p>
            )}
            {reasons.length || cautions.length ? (
              <ul className="mt-2 space-y-1 text-[0.95rem]">
                {reasons.map((r) => (
                  <li key={r} className="border-l-4 border-point pl-2">
                    {r}
                  </li>
                ))}
                {cautions.map((r) => (
                  <li key={r} className="border-l-4 border-line pl-2">
                    <b>확인</b> {r}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          <div>
            {courses.length ? (
              <ul className="divide-y divide-hair">
                {courses.map((c) => (
                  <CourseLine key={c.id} course={c} />
                ))}
              </ul>
            ) : (
              <p className="text-mute">{f.sport} 시설이에요. 등록된 강좌는 없어요.</p>
            )}
            {course_count > courses.length ? (
              <Link href={`/f/${f.id}`} className="btn-text">
                맞는 강좌 {course_count - courses.length}개 더 보기
              </Link>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
