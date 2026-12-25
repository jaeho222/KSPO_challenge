import type { Metadata } from "next";
import FitnessCheck from "@/components/FitnessCheck";

export const metadata: Metadata = { title: "체력 재보기" };

export default function FitnessPage() {
  return <FitnessCheck />;
}
