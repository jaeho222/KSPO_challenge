import { cookies } from "next/headers";

/** 동네를 고른 적이 없을 때 처음 보여줄 곳. 서울에서 등록 시설이 가장 많은 구다. */
export const FIRST_REGION = "서울 노원구";

export async function myRegion(param?: string): Promise<{ name: string; chosen: boolean }> {
  if (param) return { name: param, chosen: true };
  const saved = (await cookies()).get("kc_region")?.value;
  return saved ? { name: decodeURIComponent(saved), chosen: true } : { name: FIRST_REGION, chosen: false };
}
