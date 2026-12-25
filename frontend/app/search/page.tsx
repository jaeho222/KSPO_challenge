import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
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
    <div className="page max-w-4xl pt-5">
      <h1 className="text-[1.6rem] font-extrabold">시설 검색</h1>
      <Form action="/search" role="search" className="mt-3">
        <label htmlFor="q" className="mb-1 block font-bold">
          시설 이름, 종목, 지역
        </label>
        <div className="flex gap-2">
          <input key={q} id="q" name="q" type="search" defaultValue={q} required maxLength={60} className="field" placeholder="강동구 태권도" />
          <button className="btn shrink-0">검색</button>
        </div>
        <p className="mt-1 text-[0.9rem] text-mute">‘강동구 태권도’처럼 섞어 써도 돼요.</p>
      </Form>
      {found ? (
        <section aria-labelledby="hits" className="mt-6">
          <h2 id="hits" className="text-[1.2rem] font-extrabold">
            ‘{q}’ 검색 결과 {found.total.toLocaleString("ko-KR")}곳
          </h2>
          {found.total ? (
            <ul className="mt-2 border-t-2 border-ink">
              {found.items.map((f) => (
                <li key={f.id} className="grid gap-x-6 border-b border-line py-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                  <div>
                    <Link href={`/f/${f.id}`} className="text-[1.05rem] font-bold underline decoration-transparent underline-offset-4 hover:decoration-ink">
                      {f.name}
                    </Link>
                    <p className="text-[0.9rem] text-mute">{f.address}</p>
                  </div>
                  <p className="text-[0.95rem] sm:text-right">
                    {f.sport}
                    <span className="text-mute sm:block">
                      <span className="sm:hidden">, </span>
                      {f.course_count ? `강좌 ${f.course_count}개` : "강좌 정보 없음"}
                    </span>
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 border-y-2 border-ink py-5">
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
  );
}
