import { ChevronLeft, ChevronRight, Inbox } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../../lib/utils";
import { Button } from "./button";

export const Table = ({ children }: { children: ReactNode }) =>
  <div className="overflow-x-auto"><table className="w-full text-left text-sm">{children}</table></div>;
export const Th = ({ children, className }: { children?: ReactNode; className?: string }) =>
  <th scope="col" className={cn("whitespace-nowrap bg-muted/60 px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground", className)}>{children}</th>;
export const Td = ({ children, className, title }: { children?: ReactNode; className?: string; title?: string }) =>
  <td title={title} className={cn("px-4 py-3 align-middle", className)}>{children}</td>;

export const Skeleton = ({ className }: { className?: string }) => <div className={cn("animate-pulse rounded bg-muted", className)} />;

export const TableSkeleton = ({ cols, rows = 6 }: { cols: number; rows?: number }) => (
  <tbody>{Array.from({ length: rows }, (_, r) => (
    <tr key={r} className="border-t">{Array.from({ length: cols }, (_, c) => <Td key={c}><Skeleton className="h-4 w-full max-w-32" /></Td>)}</tr>
  ))}</tbody>
);

export function EmptyState({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-accent text-primary"><Inbox className="size-6" aria-hidden /></span>
      <p className="mt-3 font-medium">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Pagination({ page, pageSize, total, onPage }:
  { page: number; pageSize: number; total: number; onPage(p: number): void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-sm text-muted-foreground">
      <span>Showing <b className="text-foreground">{from}–{Math.min(page * pageSize, total)}</b> of <b className="text-foreground">{total}</b></span>
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}><ChevronLeft className="size-4" />Prev</Button>
        <span className="tabular-nums">{page} / {pages}</span>
        <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next<ChevronRight className="size-4" /></Button>
      </div>
    </div>
  );
}

export const PageHeader = ({ title, description, action }: { title: string; description?: string; action?: ReactNode }) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
    <div><h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}</div>
    {action}
  </div>
);
