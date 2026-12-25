import type { Metadata } from "next";
import { notFound } from "next/navigation";
import MeetupRoom from "@/components/MeetupRoom";
import { fromApi } from "@/lib/server";
import type { Meetup, MeetupComment } from "@/lib/types";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const m = await fromApi<Meetup>(`/meetups/${encodeURIComponent((await params).id)}`);
  return { title: m?.title ?? "모임을 찾을 수 없어요" };
}

export default async function MeetupPage({ params }: Props) {
  const id = encodeURIComponent((await params).id);
  const [meetup, comments] = await Promise.all([fromApi<Meetup>(`/meetups/${id}`), fromApi<MeetupComment[]>(`/meetups/${id}/comments`)]);
  if (!meetup) notFound();
  return <MeetupRoom first={meetup} firstComments={comments ?? []} />;
}
