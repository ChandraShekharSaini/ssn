import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import { Check } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";

/** shadcn/ui Checkbox (Radix). */
export function Checkbox({ className, ...p }: ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root {...p}
      className={cn("grid size-4 shrink-0 place-items-center rounded border border-input bg-card shadow-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
        "data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50", className)}>
      <CheckboxPrimitive.Indicator><Check className="size-3.5" aria-hidden /></CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}
