import { cookies } from "next/headers";

/** 서버 컴포넌트 전용. 작성자 확인용 쿠키를 그대로 넘긴다. */
export async function fromApi<T>(path: string): Promise<T | null> {
  const base = process.env.API_URL ?? "http://localhost:8000";
  const res = await fetch(`${base}/api${path}`, { cache: "no-store", headers: { cookie: (await cookies()).toString() } });
  if (res.status === 404 || res.status === 422) return null;
  if (!res.ok) throw new Error(`API ${path.split("?")[0]} ${res.status}`);
  return res.json() as Promise<T>;
}
