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
    <nav aria-label="주 메뉴" className="order-last w-full lg:order-2 lg:w-auto lg:self-stretch">
      <ul className="-mx-1.5 flex flex-wrap lg:h-full">
        {LINKS.map(([href, label]) => {
          const here = href === "/" ? path === "/" || path.startsWith("/f/") : path === href || path.startsWith(`${href}/`);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={here ? "page" : undefined}
                className={`flex min-h-11 items-center px-1.5 font-semibold sm:px-2.5 lg:min-h-[4.2rem] lg:text-[1.05rem] ${here ? "font-extrabold shadow-[inset_0_-5px_0_var(--track)]" : "hover:shadow-[inset_0_-5px_0_var(--hair)]"}`}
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
