import type { Metadata } from "next";
import PageHead from "@/components/PageHead";
import { dateText } from "@/lib/format";
import { fromApi } from "@/lib/server";
import type { DataStatus } from "@/lib/types";

export const metadata: Metadata = { title: "데이터 출처와 기준일" };

export default async function DataPage() {
  const d = (await fromApi<DataStatus>("/data"))!;
  const n = (v: number) => v.toLocaleString("ko-KR", { maximumFractionDigits: 4 });
  return (
    <>
    <PageHead floor="기타종목" title="데이터 출처와 기준일">
        <p>
          서비스에 넣은 날은 {dateText(d.loaded_at)}이에요. 받은 날 뒤에 바뀐 시설과 강좌는 반영되지 않았어요.
        </p>
    </PageHead>
    <div className="page space-y-12 pt-8">
      <section aria-labelledby="sources">
        <h2 id="sources" className="sign mb-3 text-[1.7rem]">
          쓰고 있는 공공데이터
        </h2>
        <ul className="space-y-[3px]">
          {d.sources.map((s) => (
            <li key={s.key} className="grid gap-x-6 bg-panel px-4 py-3 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto]">
              <p className="font-bold">{s.title}</p>
              <p className="text-[0.95rem] text-mute">{s.provider}</p>
              <p className="text-[0.95rem] tabular-nums md:text-right">
                {dateText(s.collected_on)}에 받음
                <span className="block">
                  {n(s.raw_rows)}줄 중 {n(s.loaded_rows)}줄 사용
                </span>
              </p>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[0.95rem] text-mute">
          겹치는 줄, 시설을 찾을 수 없는 강좌, 같은 운동이 되풀이된 영상 장면은 뺐어요. 대표자와 강사 이름, 휴대전화 번호는 싣지 않아요. 이 데이터에는
          시설의 좌표가 없어서 거리순으로는 찾을 수 없어요.
        </p>
      </section>
      <section aria-labelledby="checks">
        <h2 id="checks" className="sign mb-3 text-[1.7rem]">
          넣기 전에 한 검사 {d.checks.length}가지
        </h2>
        <p className="mb-2">막는 검사가 하나라도 실패하면 새 데이터를 넣지 않고 전 데이터를 그대로 써요.</p>
        <ul className="grid gap-[3px] lg:grid-cols-2">
          {d.checks.map((c) => (
            <li key={c.name} className="flex justify-between gap-4 bg-panel px-4 py-2.5 text-[0.95rem]">
              <span>{c.name}</span>
              <span className="shrink-0 text-right tabular-nums">
                <b>{c.ok ? "통과" : "주의"}</b> {n(c.value)} (기준 {n(c.limit)} {c.op === ">=" ? "이상" : "이하"})
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="ai">
        <h2 id="ai" className="sign mb-3 text-[1.7rem]">
          AI를 쓰는 곳
        </h2>
        {d.llm.enabled ? (
          <p>
            말로 적은 문장을 조건으로 바꿀 때만 Claude를 써요. 최근 7일에 {d.llm.calls_7d}번 불렀고 {d.llm.failed_7d}번 실패했어요. 오늘 쓴 돈은 $
            {d.llm.cost_today_usd.toFixed(4)}, 하루 상한은 ${d.llm.budget_usd}예요.
          </p>
        ) : (
          <p>지금은 AI를 쓰지 않아요. 말로 적은 문장은 정해진 규칙으로 읽고, 강좌를 고르고 순서를 정하는 것도 규칙이에요.</p>
        )}
      </section>
    </div>
    </>
  );
}
