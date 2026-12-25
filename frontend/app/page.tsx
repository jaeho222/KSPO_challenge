import Image from "next/image";
import Link from "next/link";
import ClassList from "@/components/ClassList";
import FloorMosaic from "@/components/FloorMosaic";
import HomeFinder from "@/components/HomeFinder";
import LaneBoard from "@/components/LaneBoard";
import RegionForm from "@/components/RegionForm";
import { DAYS, dateText, minutes, nextWeek, seoulNow } from "@/lib/format";
import { shortSport } from "@/lib/floors";
import { FIRST_REGION, myRegion } from "@/lib/region";
import { fromApi } from "@/lib/server";
import type { Board, Meetup, Region, Standing } from "@/lib/types";

type Search = Promise<{ region?: string; day?: string; sport?: string; view?: string }>;

export default async function Home({ searchParams }: { searchParams: Search }) {
  const q = await searchParams;
  const now = seoulNow();
  const week = nextWeek();
  const mine = await myRegion(q.region);
  const load = (name: string, day: number) => fromApi<Board>(`/board?${new URLSearchParams({ region: name, day: String(day) })}`);
  const later = (b: Board) => (b.day === now.day ? b.classes.filter((c) => minutes(c.end_time) > now.minute) : b.classes);

  let day = /^[0-6]$/.test(q.day ?? "") ? Number(q.day) : now.day;
  let board = await load(mine.name, day);
  const missing = !board;
  board ??= (await load(FIRST_REGION, day))!;
  const region = board.region.name;
  // 오늘 수업이 다 끝난 밤에는 내일을 먼저 보여준다.
  const closed = !q.day && later(board).length === 0;
  if (closed) {
    day = week[1].day;
    board = (await load(region, day))!;
  }
  const place = encodeURIComponent(region);
  const [regions, standing, meetups] = await Promise.all([
    fromApi<Region[]>("/regions"),
    fromApi<Standing>(`/regions/standing?region=${place}`),
    fromApi<Meetup[]>(`/meetups?region=${place}`),
  ]);
  const isToday = day === now.day;
  const nowMinute = isToday ? now.minute : null;
  const all = later(board);
  const counts = new Map(board.sports.map((s) => [s, all.filter((c) => c.sport === s).length]));
  const sport = q.sport && counts.has(q.sport) ? q.sport : undefined;
  const classes = sport ? all.filter((c) => c.sport === sport) : all;
  const list = q.view === "list";
  const link = (over: Record<string, string | undefined>) => {
    const query = new URLSearchParams();
    for (const [k, v] of Object.entries({ region, day: String(day), sport, view: q.view, ...over })) if (v) query.set(k, v);
    return `/?${query}#today`;
  };
  const when = isToday ? "오늘" : day === week[1].day ? "내일" : `${DAYS[day]}요일`;

  return (
    <>
      <HomeFinder
        key={region}
        regions={regions ?? []}
        region={region}
        photo={
          <span className="photo absolute inset-y-0 right-0 w-[175%] sm:w-full">
            <Image src="/floors/hero.webp" alt="" fill priority sizes="(min-width: 640px) 100vw, 175vw" className="object-cover sm:object-[80%_50%] lg:object-center" />
          </span>
        }
      />

      <section id="today" aria-labelledby="today-title" className="page pt-10 lg:pt-14">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div>
            <h2 id="today-title" className="sign text-[2.1rem] lg:text-[3rem]">
              {region} {when} {isToday ? "남은 " : ""}
              {sport ? `${shortSport(sport)} ` : ""}수업 {classes.length}개
            </h2>
            {missing ? <p className="mt-1 font-bold text-bad">‘{mine.name}’은 없는 지역이라 {FIRST_REGION}를 보여드려요.</p> : null}
            {!missing && !mine.chosen ? <p className="mt-1">아직 동네를 고르지 않으셔서 {FIRST_REGION}를 먼저 보여드려요.</p> : null}
            {closed ? <p className="mt-1">오늘 수업은 모두 끝나서 내일 수업을 보여드려요.</p> : null}
          </div>
          <RegionForm key={region} regions={regions ?? []} now={region} />
        </div>

        <nav aria-label="요일" className="mt-6 grid grid-cols-7 gap-[3px]">
          {week.map((d, i) => (
            <Link
              key={d.day}
              href={link({ day: String(d.day) })}
              scroll={false}
              aria-current={d.day === day ? "true" : undefined}
              className={`flex flex-col items-center py-2.5 leading-tight sm:flex-row sm:justify-center sm:gap-3 ${d.day === day ? "bg-track text-on-track" : "bg-panel hover:outline-[3px] hover:-outline-offset-[3px] hover:outline-ink"}`}
            >
              <span className="num text-[1.75rem] lg:text-[2.3rem]">
                <span className="sr-only">{d.month}월 </span>
                {d.date}
                <span className="sr-only">일</span>
              </span>
              <span className="text-[0.95rem] font-bold">
                {i === 0 ? "오늘" : DAYS[d.day]}
                {i ? <span className="sr-only">요일</span> : null}
                <span className="hidden font-normal lg:block">
                  수업 {board.counts[d.day]}
                </span>
              </span>
            </Link>
          ))}
        </nav>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
          <nav aria-label="종목" className="flex flex-wrap items-center gap-x-4">
            <Link href={link({ sport: undefined })} scroll={false} aria-current={!sport ? "true" : undefined} className={sportClass(!sport)}>
              모든 종목
            </Link>
            {board.sports.slice(0, 9).map((s) => (
              <Link key={s} href={link({ sport: s })} scroll={false} aria-current={sport === s ? "true" : undefined} className={sportClass(sport === s)}>
                {shortSport(s)}
              </Link>
            ))}
            {board.sports.length > 9 ? (
              <a href="#floors" className="btn-text">
                종목 {board.sports.length}가지 모두
              </a>
            ) : null}
          </nav>
          {classes.length ? (
            <p className="hidden gap-4 lg:flex">
              <Link href={link({ view: undefined })} scroll={false} aria-current={!list ? "true" : undefined} className={sportClass(!list)}>
                레인으로 보기
              </Link>
              <Link href={link({ view: "list" })} scroll={false} aria-current={list ? "true" : undefined} className={sportClass(list)}>
                시간순으로 보기
              </Link>
            </p>
          ) : null}
        </div>

        <div className="mt-4">
          {classes.length ? (
            <>
              {!list ? (
                <div className="hidden lg:block">
                  <LaneBoard classes={classes} nowMinute={nowMinute} sportLink={(s) => link({ sport: s })} />
                </div>
              ) : null}
              <div className={list ? "" : "lg:hidden"}>
                <ClassList classes={classes} first={list ? 30 : 12} />
              </div>
            </>
          ) : (
            <div className="bg-panel px-5 py-10">
              <p className="sign text-[1.6rem]">{sport ? `${shortSport(sport)} 수업이` : "시간이 정해진 수업이"} 없는 날이에요</p>
              <p className="mt-2">
                다른 날짜를 누르거나{" "}
                <Link href="/find" className="link font-bold">
                  강좌 찾기
                </Link>
                에서 여는 시간만 적힌 시설까지 찾아보세요.
              </p>
            </div>
          )}
        </div>
        <p className="mt-3 text-[0.95rem] text-mute">
          {dateText(board.collected_on)}에 받은 공공데이터예요. 공휴일과 휴강은 들어 있지 않아요. 헬스장처럼 여는 시간만 적힌 곳은{" "}
          <Link href="/find" className="link">
            강좌 찾기
          </Link>
          에서 볼 수 있어요.
        </p>
      </section>

      <section id="floors" aria-labelledby="floors-title" className="pt-14 lg:pt-20">
        <div className="page">
          <h2 id="floors-title" className="sign text-[2.1rem] lg:text-[3rem]">
            어느 바닥에 설까요?
          </h2>
          <p className="mb-5 mt-1">종목을 고르면 {region} {when} 시간표가 그 종목으로 바뀌어요.</p>
        </div>
        <FloorMosaic counts={counts} sportLink={(s) => link({ sport: s })} chosen={sport} />
      </section>

      <section aria-labelledby="town-title" className="page grid gap-x-12 gap-y-10 pt-14 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:pt-20">
        {standing ? (
          <div>
            <h2 id="town-title" className="sign text-[2.1rem] lg:text-[2.6rem]">
              {region}의 체육 시설
            </h2>
            <dl className="mt-4 grid gap-[3px] bg-solid p-[3px] text-on-solid sm:grid-cols-3">
              <Score label="등록 시설" value={standing.region.facility_count} note={`시·군·구 ${standing.total}곳 가운데 ${standing.rank}번째로 많음`} />
              <Score label="배울 수 있는 종목" value={standing.region.sport_count} note={`전국 평균 ${Math.round(standing.average_sports)}가지`} />
              <Score label="장애인 이용권 시설" value={standing.region.disability_count} note="장애인스포츠강좌이용권 등록" />
            </dl>
            <p className="mt-2 text-[0.95rem] text-mute">
              시설 수는 시·군·구 평균 {Math.round(standing.average_facilities)}곳이에요. 인구를 나눠 계산한 값은 아니에요.
            </p>
          </div>
        ) : null}
        <div>
          <h2 className="sign text-[2.1rem] lg:text-[2.6rem]">같이 운동할 사람</h2>
          {meetups?.length ? (
            <ul className="mt-4 space-y-[3px]">
              {meetups.slice(0, 4).map((m) => (
                <li key={m.id} className="relative flex items-center justify-between gap-4 bg-panel px-4 py-3">
                  <p>
                    <Link href={`/meetups/${m.id}`} className="font-bold after:absolute after:inset-0 hover:underline">
                      {m.title}
                    </Link>
                    <span className="block text-[0.95rem] text-mute">{m.sport}</span>
                  </p>
                  <p className="num text-[1.6rem]">{m.capacity ? `${m.members}/${m.capacity}` : m.members}명</p>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-4 bg-panel px-5 py-6">
              <p>아직 {region}에 모임이 없어요.</p>
              <Link href={`/meetups?region=${place}`} className="btn-line mt-3">
                첫 모임 만들기
              </Link>
            </div>
          )}
        </div>
      </section>
    </>
  );
}

function Score({ label, value, note }: { label: string; value: number; note: string }) {
  return (
    <div className="flex flex-col border-2 border-current px-4 py-3">
      <dt className="font-bold">{label}</dt>
      <dd>
        <span className="num block text-[4.2rem]">{value}</span>
        <span className="text-[0.95rem]">{note}</span>
      </dd>
    </div>
  );
}

const sportClass = (on: boolean) =>
  `inline-flex min-h-11 items-center ${on ? "font-extrabold underline decoration-track decoration-[3px] underline-offset-[7px]" : "text-mute hover:text-ink hover:underline hover:underline-offset-[7px]"}`;
