import { Star } from "lucide-react";
import { cn } from "./cn";

export function scoreTone(score: number) {
  if (score >= 80) return "text-good";
  if (score >= 65) return "text-mid";
  return "text-low";
}

/** Score 0–100 shown as /10 with one decimal. */
export function ScoreBadge({ score, source, className }: { score: number | null; source?: string | null; className?: string }) {
  if (score === null) return null;
  return (
    <span
      title={source === "legacy" ? "Calificación de tu lista original" : `Puntuación ${source ?? ""}`}
      className={cn(
        "inline-flex items-center gap-1 rounded-lg bg-ink-950/75 backdrop-blur px-1.5 py-0.5 text-xs font-semibold tabular-nums font-mono",
        scoreTone(score),
        className,
      )}
    >
      <Star className="size-3 fill-current" />
      {(score / 10).toFixed(1)}
      {source === "legacy" && <span className="text-ink-400 font-normal">*</span>}
    </span>
  );
}
