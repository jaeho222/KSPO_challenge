"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="page pt-10">
      <h1 className="text-[1.6rem] font-extrabold">정보를 불러오지 못했어요</h1>
      <p className="mt-2">서버가 잠깐 멈췄을 수 있어요. 잠시 뒤에 다시 눌러 주세요.</p>
      <button className="btn mt-4" onClick={reset}>
        다시 불러오기
      </button>
    </div>
  );
}
