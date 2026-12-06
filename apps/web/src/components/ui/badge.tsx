import type { ReactNode } from "react";
import { cn } from "../../lib/utils";

const tones = {
  success: "bg-accent text-accent-foreground",
  neutral: "bg-muted text-muted-foreground",
  info: "bg-secondary text-secondary-foreground",
  danger: "bg-destructive/10 text-destructive",
};
export const Badge = ({ tone = "neutral", children }: { tone?: keyof typeof tones; children: ReactNode }) =>
  <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium", tones[tone])}>{children}</span>;

export const StatusBadge = ({ active }: { active: boolean }) =>
  <Badge tone={active ? "success" : "neutral"}>{active ? "Active" : "Inactive"}</Badge>;
