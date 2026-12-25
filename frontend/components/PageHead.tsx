import Image from "next/image";
import { CourtArt, floorVars } from "./Floor";
import { floorOf } from "@/lib/floors";

/** 화면마다 다른 바닥 위에 제목을 놓는다. 글자는 늘 단색 바닥 위에 있고 사진은 오른쪽 끝에만 둔다. */
export default function PageHead({ floor, title, photo = true, children }: { floor: string; title: string; photo?: boolean; children?: React.ReactNode }) {
  const f = floorOf(floor);
  const src = photo ? f.photo : undefined;
  return (
    <div className="floor relative overflow-hidden" style={floorVars(floor)}>
      <div className="absolute inset-y-0 right-0 w-[32%] md:w-[46%]" aria-hidden="true">
        <CourtArt sport={floor} className="absolute inset-0 size-full" />
        {src ? <Image src={`/floors/${src}.webp`} alt="" fill priority sizes="(min-width: 768px) 46vw, 32vw" className="photo object-cover" style={{ objectPosition: f.focus }} /> : null}
      </div>
      <div className="page relative">
        <div className="flex min-h-[9.5rem] max-w-[66%] flex-col justify-center py-7 pr-4 md:min-h-[12rem] md:max-w-[52%]">
          <h1 className="sign text-[2rem] md:text-[2.7rem]">{title}</h1>
          {children ? <div className="mt-2 space-y-1">{children}</div> : null}
        </div>
      </div>
    </div>
  );
}
