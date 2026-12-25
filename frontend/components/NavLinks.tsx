"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  ["/", "시간표"],
  ["/find", "강좌 찾기"],
  ["/exercise", "운동 영상"],
  ["/fitness", "체력"],
  ["/meetups", "모임"],
  ["/me", "내 정보"],
] as const;

export default function NavLinks() {
  const path = usePathname();
  return (
    <nav aria-label="주 메뉴" className="order-last w-full lg:order-2 lg:w-auto">
      <ul className="-mx-2 flex flex-wrap">
        {LINKS.map(([href, label]) => {
          const here = href === "/" ? path === "/" || path.startsWith("/f/") : path.startsWith(href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={here ? "page" : undefined}
                className={`flex min-h-11 items-center border-b-4 px-1.5 sm:px-2 font-semibold hover:underline hover:underline-offset-4 ${here ? "border-point font-extrabold" : "border-transparent"}`}
              >
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
