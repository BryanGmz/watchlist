"use client";

import { cn } from "./cn";

interface Option<T extends string> {
  value: T;
  label: string;
  count?: number;
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  className,
  size = "md",
}: {
  value: T;
  options: Option<T>[];
  onChange: (v: T) => void;
  className?: string;
  size?: "sm" | "md";
}) {
  return (
    <div role="radiogroup" className={cn("inline-flex rounded-xl bg-ink-850 border border-ink-700 p-1 gap-1", className)}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "rounded-lg font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5",
              size === "md" ? "px-3 py-1.5 text-sm" : "px-2.5 py-1 text-xs",
              active ? "bg-ink-100 text-ink-950" : "text-ink-300 hover:text-ink-100 hover:bg-ink-800",
            )}
          >
            {o.label}
            {o.count !== undefined && (
              <span className={cn("tabular-nums text-[0.7em] rounded-md px-1.5 py-0.5", active ? "bg-ink-950/10" : "bg-ink-700/70")}>
                {o.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
