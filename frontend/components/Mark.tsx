import { MARK } from "@/lib/mark";

export default function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 108 80" className={className} aria-hidden="true">
      <path fill="currentColor" d={MARK} />
    </svg>
  );
}
