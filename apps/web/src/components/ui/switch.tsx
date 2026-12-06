import * as SwitchPrimitive from "@radix-ui/react-switch";
import { cn } from "../../lib/utils";

/** shadcn/ui Switch (Radix). */
export function Switch({ checked, onChange, label, disabled }:
  { checked: boolean; onChange(v: boolean): void; label: string; disabled?: boolean }) {
  return (
    <SwitchPrimitive.Root checked={checked} onCheckedChange={onChange} aria-label={label} disabled={disabled}
      className={cn("inline-flex h-6 w-11 shrink-0 items-center rounded-full transition disabled:opacity-50",
        "data-[state=checked]:bg-brand data-[state=unchecked]:bg-field")}>
      <SwitchPrimitive.Thumb className="block size-5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-5 data-[state=unchecked]:translate-x-0.5" />
    </SwitchPrimitive.Root>
  );
}
