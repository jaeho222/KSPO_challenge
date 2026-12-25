import type { Metadata } from "next";
import Finder from "@/components/Finder";
import { fromApi } from "@/lib/server";
import type { Region } from "@/lib/types";

export const metadata: Metadata = { title: "강좌 찾기" };

export default async function FindPage() {
  return <Finder regions={(await fromApi<Region[]>("/regions")) ?? []} />;
}
