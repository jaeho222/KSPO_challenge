import Link from "next/link";

export default function NotFound() {
  return (
    <div className="page pt-10">
      <h1 className="text-[1.6rem] font-extrabold">찾는 화면이 없어요</h1>
      <p className="mt-2">주소가 바뀌었거나 지워진 글이에요.</p>
      <p className="mt-4 flex gap-2">
        <Link href="/" className="btn">
          시간표로 가기
        </Link>
        <Link href="/find" className="btn-line">
          강좌 찾기
        </Link>
      </p>
    </div>
  );
}
