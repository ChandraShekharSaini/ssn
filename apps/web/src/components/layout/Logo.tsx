/** SSA India mark (works on light and dark) + app name. */
export function Logo({ className = "", compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={`flex items-center gap-3 ${className}`}>
      <img src="/brand/ssa-mark.png" alt="SSA India" className="h-9 w-auto rounded-xl bg-white p-1 ring-1 ring-line" />
      <span className={`leading-tight ${compact ? "hidden" : ""}`}>
        <span className="block font-display font-extrabold tracking-tight">SSA India</span>
        <span className="block text-xs text-muted-foreground">Check-ins</span>
      </span>
    </span>
  );
}
