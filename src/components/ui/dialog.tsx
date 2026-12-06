"use client";

import { Dialog as D } from "radix-ui";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./cn";

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
  /** "center" modal or right-side "sheet" */
  variant?: "center" | "sheet";
  hideHeader?: boolean;
}

export function Dialog({ open, onOpenChange, title, description, children, className, variant = "center", hideHeader }: Props) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 bg-ink-950/70 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in" />
        <D.Content
          className={cn(
            "fixed z-50 bg-ink-900 border-ink-700 shadow-2xl outline-none flex flex-col",
            variant === "center" &&
              "left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[calc(100vw-1.5rem)] max-w-lg max-h-[88dvh] rounded-2xl border",
            variant === "sheet" &&
              "inset-y-0 right-0 w-full sm:w-[min(640px,92vw)] sm:border-l overflow-hidden",
            className,
          )}
        >
          <div className={cn("flex items-start justify-between gap-4 px-5 pt-5", hideHeader && "sr-only")}>
            <div>
              <D.Title className="text-lg font-semibold tracking-tight">{title}</D.Title>
              {description ? <D.Description className="text-sm text-ink-400 mt-0.5">{description}</D.Description> : <D.Description className="sr-only">{title}</D.Description>}
            </div>
          </div>
          <D.Close
            className="absolute right-3 top-3 z-10 rounded-full p-2 text-ink-300 hover:text-white bg-ink-950/50 hover:bg-ink-800 backdrop-blur cursor-pointer"
            aria-label="Cerrar"
          >
            <X className="size-4" />
          </D.Close>
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
