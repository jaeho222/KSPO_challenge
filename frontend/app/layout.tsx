import "@fontsource/do-hyeon/400.css";
import "@fontsource/saira-condensed/latin-600.css";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import Mark from "@/components/Mark";
import NavLinks from "@/components/NavLinks";
import ViewSettings from "@/components/ViewSettings";
import { readView } from "@/lib/view";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? "http://localhost:3000"),
  title: { default: "김코치: 우리 동네 운동 강좌 찾기", template: "%s | 김코치" },
  description: "공공 체육 데이터로 사는 곳과 몸 상태에 맞는 강좌와 시설을 찾아드려요.",
};
export const viewport: Viewport = { themeColor: "#c8321f" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const view = readView((await cookies()).get("kc_view")?.value);
  return (
    <html lang="ko" data-theme={view.theme} data-size={view.size} suppressHydrationWarning>
      <body className="flex min-h-dvh flex-col">
        <a href="#main" className="btn sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50">
          본문으로 건너뛰기
        </a>
        <header className="no-print bg-paper">
          <div className="page flex flex-wrap items-center gap-x-8 py-2.5 lg:flex-nowrap lg:py-0">
            <Link href="/" className="flex items-center gap-2.5 whitespace-nowrap">
              <Mark className="h-8 w-auto text-track" />
              <span className="sign text-[1.85rem] leading-none">김코치</span>
            </Link>
            <NavLinks />
            <div className="ml-auto flex items-center gap-4 lg:order-3">
              <Link href="/search" className="btn-text">
                시설 검색
              </Link>
              <ViewSettings initial={view} />
            </div>
          </div>
        </header>
        <main id="main" tabIndex={-1} className="flex-1 pb-20 outline-none">
          {children}
        </main>
        <footer className="bg-solid text-on-solid">
          <div className="page grid gap-x-12 gap-y-5 py-9 md:grid-cols-[auto_minmax(0,1fr)]">
            <Mark className="h-12 w-auto" />
            <div className="space-y-2">
              <p>
                시설과 강좌는 국민체육진흥공단이 공개한 데이터를 2026년 9월에 받아 둔 것이에요. 실시간 정보가 아니니 등록하기 전에 시설에
                확인해 주세요.
              </p>
              <p>김코치는 의학적 진단이나 처방을 하지 않아요. 아픈 곳이 있으면 의사와 먼저 상의해 주세요.</p>
              <p>사진은 AI로 만든 이미지이고 실제 시설이 아니에요.</p>
              <p>
                <Link href="/data" className="underline underline-offset-4 hover:decoration-2">
                  데이터 출처와 기준일
                </Link>
              </p>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
