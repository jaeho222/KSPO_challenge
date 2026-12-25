import Link from "next/link";
import RegionForm from "@/components/RegionForm";
import SentenceForm from "@/components/SentenceForm";
import Timetable from "@/components/Timetable";
import { DAYS, dateText, seoulNow } from "@/lib/format";
import { FIRST_REGION, myRegion } from "@/lib/region";
import { fromApi } from "@/lib/server";
import type { Board, Meetup, Region, Standing } from "@/lib/types";

type Search = Promise<{ region?: string; day?: string; sport?: string }>;

export default async function Home({ searchParams }: { searchParams: Search }) {
  const q = await searchParams;
  const now = seoulNow();
  const day = /^[0-6]$/.test(q.day ?? "") ? Number(q.day) : now.day;
  const mine = await myRegion(q.region);
  const load = (name: string) => {
    const query = new URLSearchParams({ region: name, day: String(day) });
    if (q.sport) query.set("sport", q.sport);
    return fromApi<Board>(`/board?${query}`);
  };
  let board = await load(mine.name);
  const missing = !board;
  board ??= (await load(FIRST_REGION))!;
  const region = board.region.name;
  const place = encodeURIComponent(region);
  const [regions, standing, meetups] = await Promise.all([
    fromApi<Region[]>("/regions"),
    fromApi<Standing>(`/regions/standing?region=${place}`),
    fromApi<Meetup[]>(`/meetups?region=${place}`),
  ]);
  const isToday = day === now.day;
  const left = isToday ? board.classes.filter((c) => toMinute(c.end_time) > now.minute).length : board.classes.length;
  const link = (over: Record<string, string | undefined>) => {
    const query = new URLSearchParams();
    for (const [k, v] of Object.entries({ region, day: String(day), sport: q.sport, ...over })) if (v) query.set(k, v);
    return `/?${query}`;
  };

  return (
    <div className="page">
      <section aria-label="말로 찾기" className="border-b border-line py-5">
        <SentenceForm />
      </section>

      <div className="grid gap-x-10 gap-y-8 pt-6 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <section aria-labelledby="board-title" className="min-w-0">
          <h1 id="board-title" className="text-[1.6rem] font-extrabold leading-tight sm:text-[1.9rem]">
            {region}, {isToday ? `오늘 남은 수업 ${left}개` : `${DAYS[day]}요일 수업 ${left}개`}
          </h1>
          {missing ? <p className="mt-1 font-semibold text-bad">‘{mine.name}’은 없는 지역이라 {FIRST_REGION}를 보여드려요.</p> : null}
          {!missing && !mine.chosen ? <p className="mt-1 text-mute">아직 동네를 고르지 않으셔서 {FIRST_REGION}를 먼저 보여드려요.</p> : null}

          <nav aria-label="요일" className="mt-4 grid grid-cols-7 border-2 border-ink">
            {DAYS.map((name, i) => (
              <Link
                key={name}
                href={link({ day: String(i) })}
                scroll={false}
                aria-current={i === day ? "true" : undefined}
                className={`flex flex-col items-center py-1.5 leading-tight hover:underline ${i ? "border-l border-line" : ""} ${i === day ? "bg-solid text-on-solid" : ""}`}
              >
                <span className="font-extrabold">
                  {name}
                  <span className="sr-only">요일</span>
                </span>
                <span className="text-[0.85rem] tabular-nums">{board.counts[i]}
                  <span className="sr-only">개</span>
                </span>
                <span className={`mt-0.5 h-1 w-6 ${i === now.day ? "bg-point" : ""}`} aria-hidden="true" />
                {i === now.day ? <span className="sr-only">오늘</span> : null}
              </Link>
            ))}
          </nav>

          {board.sports.length > 1 ? (
            <nav aria-label="종목" className="mt-3 flex flex-wrap items-center gap-x-4">
              <Link href={link({ sport: undefined })} scroll={false} aria-current={!q.sport ? "true" : undefined} className={sportLink(!q.sport)}>
                모든 종목
              </Link>
              {board.sports.map((s) => (
                <Link key={s} href={link({ sport: s })} scroll={false} aria-current={q.sport === s ? "true" : undefined} className={sportLink(q.sport === s)}>
                  {s}
                </Link>
              ))}
            </nav>
          ) : null}

          <Timetable classes={board.classes} nowMinute={isToday ? now.minute : null} region={region} />

          <p className="mt-4 text-[0.9rem] text-mute">
            {dateText(board.collected_on)}에 받은 공공데이터이고, 공휴일이나 휴강은 들어 있지 않아요. 헬스장처럼 여는 시간만
            적힌 곳은{" "}
            <Link href="/find" className="link">
              강좌 찾기
            </Link>
            에서 볼 수 있어요.
          </p>
        </section>

        <aside className="space-y-8">
          <section className="rule">
            <h2 className="mb-2 text-[1.1rem] font-extrabold">동네 바꾸기</h2>
            <RegionForm key={region} regions={regions ?? []} now={region} />
          </section>

          {standing ? (
            <section className="rule">
              <h2 className="mb-2 text-[1.1rem] font-extrabold">{region}의 체육 시설</h2>
              <dl className="grid grid-cols-[1fr_auto] gap-y-1.5 tabular-nums">
                <dt>등록 시설</dt>
                <dd className="text-right font-bold">{standing.region.facility_count}곳</dd>
                <dt>시·군·구 {standing.total}곳 중</dt>
                <dd className="text-right font-bold">{standing.rank}번째로 많음</dd>
                <dt>배울 수 있는 종목</dt>
                <dd className="text-right font-bold">{standing.region.sport_count}가지</dd>
                <dt>장애인 이용권 시설</dt>
                <dd className="text-right font-bold">{standing.region.disability_count}곳</dd>
              </dl>
              <p className="mt-2 text-[0.9rem] text-mute">
                전국 평균은 시설 {Math.round(standing.average_facilities)}곳, 종목 {Math.round(standing.average_sports)}가지예요. 인구를
                나눠 계산한 값은 아니에요.
              </p>
            </section>
          ) : null}

          <section className="rule">
            <h2 className="mb-2 text-[1.1rem] font-extrabold">같이 운동할 사람</h2>
            {meetups?.length ? (
              <ul className="space-y-2">
                {meetups.slice(0, 4).map((m) => (
                  <li key={m.id}>
                    <Link href={`/meetups/${m.id}`} className="link font-semibold">
                      {m.title}
                    </Link>
                    <span className="block text-[0.9rem] text-mute">
                      {m.sport}, {m.capacity ? `${m.capacity}명 중 ${m.members}명` : `${m.members}명`} 모임
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p>
                아직 {region}에 모임이 없어요.{" "}
                <Link href={`/meetups?region=${place}`} className="link font-semibold">
                  첫 모임 만들기
                </Link>
              </p>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}

const toMinute = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const sportLink = (on: boolean) =>
  `inline-flex min-h-9 items-center border-b-2 ${on ? "border-ink font-extrabold" : "border-transparent text-mute hover:text-ink hover:underline"}`;
