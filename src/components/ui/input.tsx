import { forwardRef, type InputHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { cn } from "./cn";

const base =
  "w-full bg-ink-850 border border-ink-600/70 rounded-xl px-3.5 text-sm text-ink-100 placeholder:text-ink-400 outline-none focus:border-accent/60 focus:ring-2 focus:ring-accent/20 transition";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...props },
  ref,
) {
  return <input ref={ref} className={cn(base, "h-10", className)} {...props} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea(
  { className, ...props },
  ref,
) {
  return <textarea ref={ref} className={cn(base, "py-2.5 min-h-20 resize-y", className)} {...props} />;
});
