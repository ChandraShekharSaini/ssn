import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, BellRing, CheckCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, get } from "../lib/api";
import { cn } from "../lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "./ui";

type Item = { id: string; kind: string; title: string; body: string; url: string; read_at: string | null; created_at: string };
type Feed = { items: Item[]; unread: number };

const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h ago` : new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
};

/** Bell with an unread count. New check-ins arrive here for admins, sub-brand admins and managers (and as push when enabled). */
export function NotificationBell() {
  const qc = useQueryClient(); const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const feed = useQuery({
    queryKey: ["notifications"], queryFn: () => get<Feed>("/notifications"),
    refetchInterval: 30_000, refetchOnWindowFocus: true, retry: false,
  });
  const read = useMutation({
    mutationFn: (body: { ids?: string[]; all?: boolean }) => api.post("/notifications/read", body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });
  const unread = feed.data?.unread ?? 0;

  // Show the count on the installed app's icon and in the tab title.
  useEffect(() => {
    const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    (unread > 0 ? nav.setAppBadge?.(unread) : nav.clearAppBadge?.())?.catch(() => undefined);
    const base = document.title.replace(/^\(\d+\)\s/, "");
    document.title = unread > 0 ? `(${unread}) ${base}` : base;
  }, [unread]);

  const go = (n: Item) => { if (!n.read_at) read.mutate({ ids: [n.id] }); setOpen(false); nav(n.url); };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
          className="relative grid size-11 place-items-center rounded-full text-ink transition-colors hover:bg-ground data-[state=open]:bg-ground">
          {unread > 0 ? <BellRing className="size-5" aria-hidden /> : <Bell className="size-5" aria-hidden />}
          {unread > 0 && <span className="absolute right-1.5 top-1.5 grid min-w-5 place-items-center rounded-full bg-brand px-1 text-[length:var(--fs-micro)] font-bold text-white tabular-nums ring-2 ring-card">{unread > 9 ? "9+" : unread}</span>}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="w-[min(24rem,calc(100vw-2rem))] shadow-xl">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="text-base">Notifications</h2>
          <button type="button" disabled={!unread} onClick={() => read.mutate({ all: true })}
            className="inline-flex min-h-8 items-center gap-2 text-sm font-medium text-brand hover:underline disabled:pointer-events-none disabled:opacity-40"><CheckCheck className="size-4" aria-hidden />Mark all read</button>
        </div>
        <ul className="max-h-[min(26rem,60dvh)] divide-y divide-line overflow-y-auto" aria-live="polite">
          {feed.data?.items.map((n) => (
            <li key={n.id}>
              <button type="button" onClick={() => go(n)} className={cn("flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-ground", !n.read_at && "bg-tint/50")}>
                <span className={cn("mt-2 size-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-brand")} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{n.title}</span>
                  <span className="mt-0.5 line-clamp-2 block text-sm text-muted-foreground">{n.body}</span>
                  <time dateTime={n.created_at} className="mt-1 block text-xs text-muted-foreground">{ago(n.created_at)}</time>
                </span>
              </button>
            </li>
          ))}
          {feed.data && feed.data.items.length === 0 && (
            <li className="px-4 py-10 text-center text-sm text-muted-foreground">No notifications yet. New check-ins for your team appear here.</li>
          )}
          {feed.isError && <li className="px-4 py-10 text-center text-sm text-muted-foreground">Couldn't load notifications.</li>}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
