import Link from "next/link";
import CourseLine from "./CourseLine";
import { FloorTile } from "./Floor";
import type { Match } from "@/lib/types";

export default function MatchList({ items }: { items: Match[] }) {
  return (
    <ol className="mt-5 space-y-8">
      {items.map(({ facility: f, courses, course_count, reasons, cautions }) => {
        const sport = courses[0]?.sport ?? f.sport;
        return (
          <li key={f.id}>
            <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] bg-panel sm:grid-cols-[8.5rem_minmax(0,1fr)]">
              <FloorTile sport={sport} sizes="150px" className="min-h-[6.5rem]" />
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3">
                <div className="min-w-0">
                  <h3 className="sign text-[1.5rem]">
                    <Link href={`/f/${f.id}`} className="underline decoration-transparent underline-offset-4 hover:decoration-current">
                      {f.name}
                    </Link>
                  </h3>
                  <p className="text-[0.95rem] text-mute">{f.address}</p>
                </div>
                {f.phone ? (
                  <a href={`tel:${f.phone}`} className="num btn-line text-[1.2rem]" aria-label={`${f.name}에 전화 걸기 ${f.phone}`}>
                    {f.phone}
                  </a>
                ) : (
                  <p className="text-[0.95rem] text-mute">전화번호가 데이터에 없어요</p>
                )}
              </div>
            </div>
            {reasons.length || cautions.length ? (
              <ul className="mt-3 space-y-1">
                {reasons.map((r) => (
                  <li key={r} className="grid grid-cols-[4.2rem_minmax(0,1fr)]">
                    <b>맞는 점</b> {r}
                  </li>
                ))}
                {cautions.map((r) => (
                  <li key={r} className="grid grid-cols-[4.2rem_minmax(0,1fr)]">
                    <b>확인</b> {r}
                  </li>
                ))}
              </ul>
            ) : null}
            {courses.length ? (
              <ul className="mt-1">
                {courses.map((c) => (
                  <CourseLine key={c.id} course={c} />
                ))}
              </ul>
            ) : (
              <p className="mt-2">{f.sport} 시설이에요. 등록된 강좌는 없어요.</p>
            )}
            {course_count > courses.length ? (
              <Link href={`/f/${f.id}`} className="btn-text">
                맞는 강좌 {course_count - courses.length}개 더 보기
              </Link>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
