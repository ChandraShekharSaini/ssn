import type { LucideIcon } from "lucide-react";
import { Eye, EyeOff } from "lucide-react";
import { forwardRef, useId, useState, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";
import { cn } from "../../lib/utils";
import { Label } from "./label";

// No width here on purpose: cn() below is a plain string-joiner, not tailwind-merge, so whichever
// width utility the cascade (not the markup order) resolves last wins. Callers add their own width.
const control = "w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground shadow-xs placeholder:text-muted-foreground/70 transition disabled:cursor-not-allowed disabled:opacity-60 aria-[invalid=true]:border-destructive";

export function Field({ label, error, hint, children, htmlFor }:
  { label: string; error?: string; hint?: string; children: ReactNode; htmlFor: string }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && !error && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && <p id={`${htmlFor}-err`} role="alert" className="text-xs font-medium text-destructive">{error}</p>}
    </div>
  );
}

type Base = { label: string; error?: string; hint?: string };

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & Base & {
  large?: boolean;
  icon?: LucideIcon;
  /** Show/hide toggle for password fields. Defaults to true when type is password. */
  revealable?: boolean;
}>(
  function Input({ label, error, hint, className, large, icon: Icon, id, type, revealable, ...p }, ref) {
    const uid = useId(); const fid = id ?? uid;
    const canReveal = revealable ?? type === "password";
    const [visible, setVisible] = useState(false);
    const inputType = canReveal && type === "password" ? (visible ? "text" : "password") : type;
    return (
      <Field label={label} error={error} hint={hint} htmlFor={fid}>
        <div className="relative">
          {Icon && <Icon className="pointer-events-none absolute left-3.5 top-1/2 size-4.5 -translate-y-1/2 text-muted-foreground" aria-hidden />}
          <input ref={ref} id={fid} type={inputType} aria-invalid={!!error} aria-describedby={error ? `${fid}-err` : undefined} {...p}
            className={cn(control, large ? "h-12 text-base" : "h-10", Icon && "pl-10", canReveal && type === "password" && "pr-10", className)} />
          {canReveal && type === "password" && (
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setVisible((v) => !v)}
              className="absolute right-1.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground"
              aria-label={visible ? "Hide password" : "Show password"}
              aria-pressed={visible}
            >
              {visible ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
            </button>
          )}
        </div>
      </Field>
    );
  });

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & Base>(
  function Textarea({ label, error, hint, className, id, ...p }, ref) {
    const uid = useId(); const fid = id ?? uid;
    return (
      <Field label={label} error={error} hint={hint} htmlFor={fid}>
        <textarea ref={ref} id={fid} aria-invalid={!!error} rows={3} {...p} className={cn(control, "py-2", className)} />
      </Field>
    );
  });
