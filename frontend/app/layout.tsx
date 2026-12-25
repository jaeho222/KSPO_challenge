import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import Image from "next/image";
import Link from "next/link";
import NavLinks from "@/components/NavLinks";
import ViewSettings from "@/components/ViewSettings";
import { readView } from "@/lib/view";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? "http://localhost:3000"),
  title: { default: "김코치: 우리 동네 운동 강좌 시간표", template: "%s | 김코치" },
  description: "공공 체육 데이터로 사는 곳과 몸 상태에 맞는 강좌와 시설을 찾아드려요.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const view = readView((await cookies()).get("kc_view")?.value);
  return (
    <html lang="ko" data-theme={view.theme} data-size={view.size} suppressHydrationWarning>
      <body className="flex min-h-dvh flex-col">
        <a href="#main" className="btn sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50">
          본문으로 건너뛰기
        </a>
        <header className="no-print border-b-2 border-ink">
          <div className="stripes h-1.5" aria-hidden="true" />
          <div className="page flex flex-wrap items-center gap-x-6 gap-y-1 py-2">
            <Link href="/" className="flex items-center gap-2 whitespace-nowrap text-[1.35rem] font-extrabold">
              <Image src="/logo.png" alt="" width={38} height={38} priority className="rounded-md bg-white" />
              김코치
            </Link>
            <div className="ml-auto flex gap-2 lg:order-3">
              <Link href="/search" className="btn-line">
                시설 검색
              </Link>
              <ViewSettings initial={view} />
            </div>
            <NavLinks />
          </div>
        </header>
        <main id="main" tabIndex={-1} className="flex-1 pb-16 outline-none">
          {children}
        </main>
        <footer className="border-t border-line bg-panel">
          <div className="page space-y-2 py-6 text-[0.9rem] text-mute">
            <p>
              시설과 강좌는 국민체육진흥공단이 공개한 데이터를 2026년 9월에 받아 둔 것이에요. 실시간 정보가 아니니 등록하기 전에
              시설에 확인해 주세요.
            </p>
            <p>김코치는 의학적 진단이나 처방을 하지 않아요. 아픈 곳이 있으면 의사와 먼저 상의해 주세요.</p>
            <p>
              <Link href="/data" className="link">
                데이터 출처와 기준일
              </Link>
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
