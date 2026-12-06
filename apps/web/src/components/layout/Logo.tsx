/** Amberstone mark (gold, works on light and dark) + app name. */
export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`flex items-center gap-3 ${className}`}>
      <img src="/brand/amberstone-mark.png" alt="Amberstone" className="h-9 w-auto" />
      <span className="leading-tight">
        <span className="block font-semibold tracking-tight">Amberstone</span>
        <span className="block text-xs text-muted-foreground">Reception Check-ins</span>
      </span>
    </span>
  );
}
