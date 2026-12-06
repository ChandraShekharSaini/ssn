import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../../lib/utils";
import { Button } from "./button";

/** shadcn/ui Dialog (Radix): focus trap, Esc to close and inert background; popovers nest correctly inside it. */
export function Dialog({ open, onClose, title, description, children, wide }:
  { open: boolean; onClose(): void; title: string; description?: string; children: ReactNode; wide?: boolean }) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-[oklch(0.2_0.03_260/0.45)] backdrop-blur-[2px]" />
        <DialogPrimitive.Content
          className={cn("fixed left-1/2 top-1/2 z-40 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border bg-card text-card-foreground shadow-2xl outline-none",
            wide ? "max-w-2xl" : "max-w-md")}>
          <div className="flex items-start justify-between gap-4 border-b px-5 py-4">
            <div>
              <DialogPrimitive.Title className="text-lg font-semibold">{title}</DialogPrimitive.Title>
              <DialogPrimitive.Description className={cn("mt-0.5 text-sm text-muted-foreground", !description && "sr-only")}>{description ?? title}</DialogPrimitive.Description>
            </div>
            <DialogPrimitive.Close asChild><Button variant="ghost" size="icon" aria-label="Close"><X className="size-4" /></Button></DialogPrimitive.Close>
          </div>
          <div className="px-5 py-5">{children}</div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
