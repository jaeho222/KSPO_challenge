import type { Metadata } from "next";
import MyInfo from "@/components/MyInfo";
import { fromApi } from "@/lib/server";
import type { Inquiry } from "@/lib/types";

export const metadata: Metadata = { title: "내 정보" };

export default async function MePage() {
  const [inquiries, records] = await Promise.all([fromApi<Inquiry[]>("/inquiries"), fromApi<Record<string, number>>("/fitness/records")]);
  return <MyInfo inquiries={inquiries ?? []} records={records ?? {}} />;
}
