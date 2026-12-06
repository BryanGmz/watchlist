"use client";

import { Popover as P } from "radix-ui";
import type { ReactNode } from "react";
import { cn } from "./cn";

export function Popover({ trigger, children, className, align = "start" }: { trigger: ReactNode; children: ReactNode; className?: string; align?: "start" | "end" | "center" }) {
  return (
    <P.Root>
      <P.Trigger asChild>{trigger}</P.Trigger>
      <P.Portal>
        <P.Content
          align={align}
          sideOffset={8}
          className={cn("z-50 rounded-2xl border border-ink-700 bg-ink-900/95 backdrop-blur-xl p-3 shadow-2xl outline-none", className)}
        >
          {children}
        </P.Content>
      </P.Portal>
    </P.Root>
  );
}
