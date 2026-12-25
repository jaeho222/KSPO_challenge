import type { Metadata } from "next";
import ExerciseGuide from "@/components/ExerciseGuide";

export const metadata: Metadata = { title: "운동 영상" };

export default function ExercisePage() {
  return <ExerciseGuide />;
}
