import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import CourseLine from "@/components/CourseLine";
import InquiryForm from "@/components/InquiryForm";
import Reviews from "@/components/Reviews";
import { dateText } from "@/lib/format";
import { fromApi } from "@/lib/server";
import type { FacilityDetail, Reviews as ReviewData } from "@/lib/types";

type Props = { params: Promise<{ id: string }> };
const load = (id: string) => fromApi<FacilityDetail>(`/facilities/${encodeURIComponent(id)}`);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const f = await load((await params).id);
  return { title: f ? `${f.name}, ${f.region}` : "시설을 찾을 수 없어요" };
}

export default async function FacilityPage({ params }: Props) {
  const { id } = await params;
  const f = await load(id);
  if (!f) notFound();
  const reviews = await fromApi<ReviewData>(`/facilities/${f.id}/reviews`);
  const general = f.courses.filter((c) => c.kind === "general");
  const disability = f.courses.filter((c) => c.kind === "disability");
  const map = `https://map.naver.com/p/search/${encodeURIComponent(f.address)}`;
  return (
    <div className="page grid gap-x-10 gap-y-8 pt-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 space-y-9">
        <section>
          <h1 className="text-[1.7rem] font-extrabold leading-tight sm:text-[2rem]">{f.name}</h1>
          <p className="mt-1 text-mute">
            {f.region} {f.sport} 시설
          </p>
          {!f.active ? <p className="mt-2 border-2 border-ink p-3 font-semibold">가장 최근 데이터에는 없는 시설이에요. 문을 닫았을 수 있어요.</p> : null}
          <dl className="mt-4 grid grid-cols-[5.5rem_minmax(0,1fr)] gap-y-2 border-y-2 border-ink py-3">
            <dt className="font-bold">주소</dt>
            <dd>
              {f.address}
              {f.address_detail ? `, ${f.address_detail}` : ""}{" "}
              <a href={map} target="_blank" rel="noreferrer" className="link whitespace-nowrap">
                지도에서 보기(새 창)
              </a>
            </dd>
            <dt className="font-bold">이용권</dt>
            <dd>
              {[f.voucher ? "스포츠강좌이용권" : null, f.disability ? "장애인스포츠강좌이용권" : null].filter(Boolean).join(", ")} 등록 시설
            </dd>
            <dt className="font-bold">접근성</dt>
            <dd>
              {reviews?.tags.length
                ? `이용한 분들이 알려줬어요: ${reviews.tags.map((t) => `${t.tag}(${t.count}명)`).join(", ")}`
                : "경사로나 엘리베이터 정보가 아직 없어요. 다녀오셨다면 후기에 남겨 주세요."}
            </dd>
          </dl>
        </section>

        {general.length ? (
          <section aria-labelledby="courses">
            <h2 id="courses" className="text-[1.3rem] font-extrabold">
              강좌 {general.length}개
            </h2>
            <ul className="mt-2 divide-y divide-hair border-y border-ink">
              {general.map((c) => (
                <CourseLine key={c.id} course={c} detail />
              ))}
            </ul>
          </section>
        ) : null}
        {disability.length ? (
          <section aria-labelledby="disability">
            <h2 id="disability" className="text-[1.3rem] font-extrabold">
              장애인스포츠강좌이용권 강좌 {disability.length}개
            </h2>
            <ul className="mt-2 divide-y divide-hair border-y border-ink">
              {disability.map((c) => (
                <CourseLine key={c.id} course={c} detail />
              ))}
            </ul>
          </section>
        ) : null}
        {!f.courses.length ? <p className="border-y border-ink py-5">등록된 강좌 정보가 없어요. 무엇을 배울 수 있는지 시설에 물어보세요.</p> : null}
        <p className="text-[0.9rem] text-mute">
          {dateText(f.collected_on)}에 받은 공공데이터예요. 금액은 데이터에 적힌 결제 금액이고 횟수나 기간은 강좌마다 달라요.
        </p>
        <Reviews facilityId={f.id} initial={reviews} />
      </div>

      <aside className="space-y-8">
        <section className="rule">
          <h2 className="text-[1.1rem] font-extrabold">시설에 직접 물어보기</h2>
          {f.phone ? (
            <>
              <a href={`tel:${f.phone}`} className="btn mt-2 w-full text-[1.15rem] tabular-nums">
                {f.phone} 전화 걸기
              </a>
              <p className="mt-2 text-[0.95rem] text-mute">자리가 있는지, 처음 온 사람도 되는지, 대상 나이를 물어보세요.</p>
            </>
          ) : (
            <p className="mt-2">데이터에 전화번호가 없어요. 지도에서 시설을 찾아 연락해 주세요.</p>
          )}
        </section>
        <InquiryForm facilityId={f.id} facility={f.name} courses={[...new Set(f.courses.map((c) => c.name))].slice(0, 60)} />
        <p>
          <Link href={`/?region=${encodeURIComponent(f.region)}`} className="link font-semibold">
            {f.region} 시간표 보기
          </Link>
        </p>
      </aside>
    </div>
  );
}
