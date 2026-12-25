import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { FloorTile } from "@/components/Floor";
import PageHead from "@/components/PageHead";
import { fromApi } from "@/lib/server";
import type { SearchOut } from "@/lib/types";

export const metadata: Metadata = { title: "시설 검색" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const { q: raw = "", page = "1" } = await searchParams;
  const q = raw.trim().slice(0, 60);
  const found = q ? await fromApi<SearchOut>(`/search?q=${encodeURIComponent(q)}&page=${Number(page) || 1}`) : null;
  const pages = found ? Math.ceil(found.total / found.size) : 0;
  const link = (n: number) => `/search?q=${encodeURIComponent(q)}&page=${n}`;
  return (
    <>
    <PageHead floor="종합체육시설" title="시설 검색" />
    <div className="page max-w-5xl pt-7">
      <Form action="/search" role="search">
        <label htmlFor="q" className="sign mb-1.5 block text-[1.35rem]">
          시설 이름, 종목, 지역
        </label>
        <div className="flex">
          <input key={q} id="q" name="q" type="search" defaultValue={q} required maxLength={60} className="field" placeholder="강동구 태권도" />
          <button className="btn shrink-0">검색</button>
        </div>
        <p className="mt-1 text-[0.95rem] text-mute">‘강동구 태권도’처럼 섞어 써도 돼요.</p>
      </Form>
      {found ? (
        <section aria-labelledby="hits" className="mt-6">
          <h2 id="hits" className="sign text-[1.8rem]">
            ‘{q}’ 검색 결과 {found.total.toLocaleString("ko-KR")}곳
          </h2>
          {found.total ? (
            <ul className="mt-3 space-y-[3px]">
              {found.items.map((f) => (
                <li key={f.id} className="relative grid grid-cols-[4.6rem_minmax(0,1fr)] items-center gap-x-4 bg-panel pr-4 hover:outline-[3px] hover:-outline-offset-[3px] hover:outline-ink sm:grid-cols-[6rem_minmax(0,1fr)_auto]">
                  <FloorTile sport={f.sport} sizes="110px" className="row-span-2 h-full min-h-[5rem] sm:row-span-1" />
                  <div className="pt-2.5 sm:py-3">
                    <Link href={`/f/${f.id}`} className="text-[1.15rem] font-bold after:absolute after:inset-0">
                      {f.name}
                    </Link>
                    <p className="text-[0.95rem] text-mute">{f.address}</p>
                  </div>
                  <p className="col-start-2 pb-2.5 font-bold sm:col-start-auto sm:p-0 sm:text-right">
                    {f.sport}
                    <span className="font-normal text-mute sm:block">
                      <span className="sm:hidden">, </span>
                      {f.course_count ? `강좌 ${f.course_count}개` : "강좌 정보 없음"}
                    </span>
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 bg-panel px-5 py-6">
              찾는 곳이 데이터에 없어요. 이름을 짧게 줄이거나{" "}
              <Link href="/find" className="link font-semibold">
                조건으로 찾기
              </Link>
              를 해보세요.
            </p>
          )}
          {pages > 1 ? (
            <nav aria-label="결과 쪽" className="mt-6 flex items-center justify-center gap-4">
              {found.page > 1 ? <Link href={link(found.page - 1)} className="btn-line">이전</Link> : null}
              <span className="tabular-nums">
                {pages}쪽 중 {found.page}쪽
              </span>
              {found.page < pages ? <Link href={link(found.page + 1)} className="btn-line">다음</Link> : null}
            </nav>
          ) : null}
        </section>
      ) : null}
    </div>
    </>
  );
}
