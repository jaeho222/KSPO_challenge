import type { Metadata } from "next";
import Link from "next/link";
import MeetupForm from "@/components/MeetupForm";
import RegionForm from "@/components/RegionForm";
import { dateText } from "@/lib/format";
import { myRegion } from "@/lib/region";
import { fromApi } from "@/lib/server";
import type { Meetup, Region } from "@/lib/types";

export const metadata: Metadata = { title: "운동 모임" };

export default async function MeetupsPage({ searchParams }: { searchParams: Promise<{ region?: string }> }) {
  const { name } = await myRegion((await searchParams).region);
  const [regions, meetups] = await Promise.all([
    fromApi<Region[]>("/regions"),
    fromApi<Meetup[]>(`/meetups?region=${encodeURIComponent(name)}`),
  ]);
  return (
    <div className="page grid gap-x-10 gap-y-8 pt-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <section className="min-w-0">
        <h1 className="text-[1.6rem] font-extrabold">{name} 운동 모임</h1>
        {meetups?.length ? (
          <ul className="mt-4 border-t-2 border-ink">
            {meetups.map((m) => {
              const full = m.capacity !== null && m.members >= m.capacity;
              return (
                <li key={m.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 border-b border-line py-3">
                  <div>
                    <Link href={`/meetups/${m.id}`} className="text-[1.1rem] font-bold underline decoration-transparent underline-offset-4 hover:decoration-ink">
                      {m.title}
                    </Link>
                    <p className="text-[0.9rem] text-mute">
                      {m.sport}, {m.nickname}, {dateText(m.created_at)}
                      {m.comments ? `, 댓글 ${m.comments}개` : ""}
                    </p>
                  </div>
                  <p className="text-right tabular-nums">
                    <b>{m.capacity ? `${m.members}/${m.capacity}명` : `${m.members}명`}</b>
                    <span className="block text-[0.9rem] text-mute">{m.joined ? "참여 중" : full ? "정원 참" : "자리 있음"}</span>
                  </p>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="mt-4 border-y-2 border-ink py-8">
            <p className="text-[1.1rem] font-bold">아직 이 동네에 모임이 없어요.</p>
            <p className="mt-1">같이 걸을 사람 한 명만 있어도 모임이에요. 첫 모임을 만들어 보세요.</p>
          </div>
        )}
        <div className="mt-6">
          <MeetupForm key={name} region={name} />
        </div>
      </section>
      <aside className="space-y-8">
        <section className="rule">
          <h2 className="mb-2 text-[1.1rem] font-extrabold">다른 동네 모임</h2>
          <RegionForm key={name} regions={regions ?? []} now={name} path="/meetups" />
        </section>
        <section className="rule">
          <h2 className="mb-2 text-[1.1rem] font-extrabold">처음 만날 때</h2>
          <ul className="list-inside list-disc space-y-1">
            <li>전화번호와 집 주소는 글에 적지 마세요.</li>
            <li>첫 만남은 사람이 많은 공공 체육시설에서 하세요.</li>
            <li>참가비를 먼저 보내 달라는 모임은 조심하세요.</li>
          </ul>
        </section>
      </aside>
    </div>
  );
}
