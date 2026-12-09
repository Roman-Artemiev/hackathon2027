import type { GrinchMeta } from "./types";

export const meta: GrinchMeta = {
  name: "Placeholder b",
  style: "Not drawn yet",
  bg: "#16301f",
  ink: "#f4f7f2",
  font: "bricolage",
};

export default function Art({ className }: { uid: string; className?: string }) {
  return (
    <svg viewBox="0 0 400 400" className={className} aria-hidden>
      <circle cx="200" cy="200" r="120" fill="#a3e635" />
    </svg>
  );
}
