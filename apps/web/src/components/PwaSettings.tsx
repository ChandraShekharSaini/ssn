import { Bell, BellOff, CheckCircle2, Download, MonitorSmartphone, Share } from "lucide-react";
import { useEffect, useState } from "react";
import {
  dismissInstallPrompt,
  isIos,
  isStandalone,
  notificationPermission,
  notificationsPreferred,
  requestNotificationPermission,
  setNotificationsPreferred,
  showAppNotification,
  type BeforeInstallPromptEvent,
} from "../lib/pwa";
import { Button, Card, CardHeader, Switch, useToast } from "./ui";
import { Dialog } from "./ui/dialog";

/** Profile controls: install as app + notification preference. */
export function PwaSettings() {
  const toast = useToast();
  const [standalone, setStandalone] = useState(isStandalone);
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [perm, setPerm] = useState(notificationPermission);
  const [enabled, setEnabled] = useState(notificationsPreferred);
  const [iosHelp, setIosHelp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(display-mode: standalone)");
    const sync = () => setStandalone(isStandalone());
    mq.addEventListener?.("change", sync);
    const onBip = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setDeferred(null);
      setStandalone(true);
    };
    window.addEventListener("beforeinstallprompt", onBip);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      mq.removeEventListener?.("change", sync);
      window.removeEventListener("beforeinstallprompt", onBip);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const install = async () => {
    if (isIos() && !deferred) {
      setIosHelp(true);
      return;
    }
    if (!deferred) {
      toast.error("Install isn't available in this browser yet. Try Chrome or Edge on desktop/Android.");
      return;
    }
    setBusy(true);
    try {
      await deferred.prompt();
      const { outcome } = await deferred.userChoice;
      if (outcome === "accepted") {
        dismissInstallPrompt();
        setDeferred(null);
        toast.success("Installing Check-ins…");
      }
    } finally {
      setBusy(false);
    }
  };

  const toggleNotify = async (on: boolean) => {
    if (!on) {
      setNotificationsPreferred(false);
      setEnabled(false);
      toast.success("Notifications turned off on this device");
      return;
    }
    const result = await requestNotificationPermission();
    setPerm(result);
    if (result === "granted") {
      setEnabled(true);
      toast.success("Notifications enabled");
      await showAppNotification("Notifications on", {
        body: "You'll get alerts when an app update is ready.",
        tag: "pwa-notify-on",
        url: "/profile",
      });
    } else if (result === "denied") {
      setEnabled(false);
      toast.error("Notifications are blocked. Allow them in your browser or system settings.");
    } else {
      setEnabled(false);
    }
  };

  const sendTest = async () => {
    setTesting(true);
    try {
      if (notificationPermission() !== "granted") {
        const result = await requestNotificationPermission();
        setPerm(result);
        if (result !== "granted") {
          toast.error("Allow notifications first");
          return;
        }
        setEnabled(true);
      }
      setNotificationsPreferred(true);
      const ok = await showAppNotification("Test notification", {
        body: "SSA India Check-ins can reach you on this device.",
        tag: "pwa-test",
        url: "/profile",
      });
      if (ok) toast.success("Test notification sent");
      else toast.error("Couldn't show a notification");
    } finally {
      setTesting(false);
    }
  };

  const installAvailable = Boolean(deferred) || (isIos() && !standalone);

  return (
    <>
      <Card>
        <CardHeader
          title="App on this device"
          description="Install Check-ins and choose how you're notified."
          action={<MonitorSmartphone className="size-5 text-muted-foreground" aria-hidden />}
        />
        <div className="divide-y">
          <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="font-medium">Install as app</p>
              <p className="text-sm text-muted-foreground">
                {standalone
                  ? "You're using the installed app."
                  : installAvailable
                    ? "Add a home-screen icon for full-screen access."
                    : "Open this site in Chrome, Edge, or Safari to install."}
              </p>
            </div>
            {standalone ? (
              <span className="inline-flex items-center gap-2 self-start rounded-xl bg-accent px-3 py-2 text-sm font-medium text-accent-foreground sm:self-auto">
                <CheckCircle2 className="size-4 text-primary" aria-hidden /> Installed
              </span>
            ) : (
              <Button variant="outline" onClick={() => void install()} loading={busy} disabled={!installAvailable}>
                <Download className="size-4" /> Install app
              </Button>
            )}
          </div>

          <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="font-medium flex items-center gap-2">
                {enabled && perm === "granted" ? <Bell className="size-4 text-primary" /> : <BellOff className="size-4 text-muted-foreground" />}
                App notifications
              </p>
              <p className="text-sm text-muted-foreground">
                {perm === "unsupported"
                  ? "This browser doesn't support notifications."
                  : perm === "denied"
                    ? "Blocked in browser settings — re-enable there to use this."
                    : "Alert when a new version of the app is ready."}
              </p>
            </div>
            <Switch
              label="Enable app notifications"
              checked={enabled && perm === "granted"}
              disabled={perm === "unsupported" || perm === "denied"}
              onChange={(v) => void toggleNotify(v)}
            />
          </div>

          {perm !== "unsupported" && (
            <div className="flex items-center justify-between gap-4 p-5">
              <p className="text-sm text-muted-foreground">Send a sample notification to this device.</p>
              <Button variant="ghost" size="sm" loading={testing} onClick={() => void sendTest()}>
                Test
              </Button>
            </div>
          )}
        </div>
      </Card>

      <Dialog
        open={iosHelp}
        onClose={() => setIosHelp(false)}
        title="Install on iPhone or iPad"
        description="Use Safari's Share sheet to add Check-ins to your Home Screen."
      >
        <ol className="space-y-3 text-sm">
          <li className="flex gap-3">
            <span className="grid size-6 shrink-0 place-items-center rounded-ctl bg-accent tabular-nums text-xs font-medium">1</span>
            <span>Tap <Share className="mx-1 inline size-3.5 align-text-bottom text-primary" aria-hidden /> Share in Safari.</span>
          </li>
          <li className="flex gap-3">
            <span className="grid size-6 shrink-0 place-items-center rounded-ctl bg-accent tabular-nums text-xs font-medium">2</span>
            <span>Choose <strong>Add to Home Screen</strong>, then <strong>Add</strong>.</span>
          </li>
        </ol>
        <div className="mt-5 flex justify-end">
          <Button onClick={() => setIosHelp(false)}>Got it</Button>
        </div>
      </Dialog>
    </>
  );
}
