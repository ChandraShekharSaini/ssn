import * as LabelPrimitive from "@radix-ui/react-label";
import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";

/** shadcn/ui Label (Radix). */
export function Label({ className, ...p }: ComponentProps<typeof LabelPrimitive.Root>) {
  return <LabelPrimitive.Root {...p} className={cn("text-sm font-medium leading-none text-foreground", className)} />;
}
