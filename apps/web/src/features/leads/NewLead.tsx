import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Check, CheckCircle2, CircleAlert, Copy, Mail, Phone, ShieldCheck, User, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import hotToast, { Toaster } from "react-hot-toast";
import { Controller, useForm, type FieldErrors } from "react-hook-form";
import { z } from "zod";
import { BrandMark, Button, Card, Combobox, Input, PhotoUpload, Skeleton, Textarea, useToast, Alert } from "../../components/ui";
import { api, ApiError, get } from "../../lib/api";
import { cn, initials } from "../../lib/utils";
import type { Lead, SubBrand } from "../../types/api";

const schema = z.object({
  full_name: z.string().trim().min(2, "Enter the visitor's full name").max(200),
  email: z.string().trim().email("Enter a valid email address"),
  phone: z.string().trim().min(7, "Enter a valid phone number").max(32),
  sub_brand_id: z.string().min(1, "Select a sub-brand"),
  photo_id: z.string().optional(),
  reason: z.string().trim().min(3, "Tell us why you are visiting").max(500, "Keep it under 500 characters"),
});
type Form = z.infer<typeof schema>;
const FIELD_LABEL: Record<keyof Form, string> = {
  sub_brand_id: "Who you're visiting", full_name: "Full name", phone: "Phone number", email: "Email address", reason: "Reason for visit", photo_id: "Photo",
};
const TOAST_ID = "checkin-error"; // one toast at a time: a new error replaces the old one instead of stacking

/** Toast for a form that can't be submitted yet. The inline messages under each field stay; the toast says what's wrong at a glance. */
function toastInvalid(errs: FieldErrors<Form>) {
  const keys = (Object.keys(errs) as (keyof Form)[]).filter((k) => errs[k]);
  if (!keys.length) return;
  hotToast.error(
    <div className="space-y-1">
      <p className="font-semibold">{keys.length === 1 ? "One detail needs attention" : `${keys.length} details need attention`}</p>
      <ul className="list-disc pl-4 text-sm font-normal">{keys.map((k) => <li key={k}>{FIELD_LABEL[k]}: {String(errs[k]?.message ?? "check this field")}</li>)}</ul>
    </div>,
    { id: TOAST_ID, duration: 6000 },
  );
}
const empty: Form = { full_name: "", email: "", phone: "", sub_brand_id: "", reason: "", photo_id: "" };

export default function NewLead() {
  const [created, setCreated] = useState<Lead | null>(null);
  const [formError, setFormError] = useState(""); const [uploading, setUploading] = useState(false);
  // One key per submission attempt: retries/double-clicks reuse it, a new lead gets a fresh one.
  const idemKey = useRef(crypto.randomUUID());

  const { register, handleSubmit, control, watch, reset, setError, setValue, formState: { errors } } =
    useForm<Form>({ resolver: zodResolver(schema), defaultValues: empty });

  const subBrands = useQuery({ queryKey: ["public-sub-brands"], queryFn: () => get<SubBrand[]>("/public/sub-brands") });
  const subBrandId = watch("sub_brand_id");
  const reason = watch("reason");

  const submit = useMutation({
    mutationFn: async ({ photo_id, ...v }: Form) =>
      (await api.post<{ data: Lead }>("/leads", photo_id ? { ...v, photo_id } : v, { headers: { "Idempotency-Key": idemKey.current } })).data.data,
    onSuccess: setCreated,
    onError: (e: ApiError) => {
      setFormError("");
      const fieldErrs = Object.entries(e.fields);
      if (fieldErrs.length) {
        fieldErrs.forEach(([f, m]) => setError(f as keyof Form, { message: m }));
        hotToast.error("Please fix the highlighted fields and try again.", { id: TOAST_ID });
      } else { setFormError(e.message); hotToast.error(e.message, { id: TOAST_ID }); }
    },
  });

  const another = () => {
    idemKey.current = crypto.randomUUID();
    reset(empty); setCreated(null); setFormError("");
    setTimeout(() => window.scrollTo({ top: 0 }), 0);
  };

  if (created) return <Done lead={created} onNext={another} />;

  const options = subBrands.data ?? [];
  const chosen = options.find((o) => o.id === subBrandId);
  return (
    <div className="mx-auto w-full max-w-xl space-y-6">
      <Toaster position="top-center" gutter={12} containerStyle={{ top: 80 }}
        toastOptions={{
          style: { background: "var(--card)", color: "var(--ink)", border: "1px solid var(--line)", borderRadius: 16, padding: "12px 16px", fontSize: 14, maxWidth: 420, boxShadow: "0 10px 30px -10px rgb(0 0 0 / 0.25)" },
          error: { iconTheme: { primary: "var(--danger)", secondary: "#fff" }, ariaProps: { role: "alert", "aria-live": "assertive" } },
        }} />
      <header className="space-y-2 text-center">
        <h1 className="text-balance">Welcome. Let's check you in.</h1>
        <p className="text-muted-foreground">Three quick steps. Your host is notified the moment you finish.</p>
      </header>

      <Card className="p-5 sm:p-8">
        <form onSubmit={handleSubmit((v) => !submit.isPending && submit.mutate(v), toastInvalid)} noValidate className="space-y-8">
          <Step n={1} title="Who are you here to see?">
            <Controller control={control} name="sub_brand_id" render={({ field }) => subBrands.isLoading ? (
              <div className="grid gap-3 sm:grid-cols-2"><Skeleton className="h-20" /><Skeleton className="h-20" /></div>
            ) : options.length > 6 ? (
              <Combobox label="Sub-brand" size="lg" searchable value={field.value} onChange={field.onChange} placeholder="Search sub-brand or brand" searchPlaceholder="Search sub-brand or brand" emptyText="No matching sub-brands"
                options={options.map((s) => ({ value: s.id, label: s.name, group: s.brand.name, display: `${s.name} - ${s.brand.name}` }))} error={errors.sub_brand_id?.message} />
            ) : (
              <div>
                <div role="radiogroup" aria-label="Sub-brand" aria-invalid={!!errors.sub_brand_id} className="grid gap-3 sm:grid-cols-2">
                  {options.map((s) => {
                    const on = field.value === s.id;
                    return (
                      <button key={s.id} type="button" role="radio" aria-checked={on} onClick={() => field.onChange(s.id)}
                        className={cn("relative flex min-h-20 cursor-pointer items-center gap-3 rounded-2xl border-2 p-3.5 text-left transition-all duration-150 active:scale-[0.99]",
                          on ? "border-brand bg-tint" : "border-line bg-card hover:border-blush hover:bg-tint/40")}>
                        {s.logo_url ? <BrandMark name={s.name} logoUrl={s.logo_url} bg={s.logo_bg} className="size-11 text-base" /> : <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl font-display text-base font-extrabold transition-colors", on ? "bg-brand text-white" : "bg-ground text-deep ring-1 ring-line ring-inset")} aria-hidden>{initials(s.name)}</span>}
                        <span className="min-w-0 flex-1"><span className="block truncate font-display text-base font-bold">{s.name}</span><span className="block truncate text-sm text-muted-foreground">{s.brand.name}</span></span>
                        <span className={cn("grid size-6 shrink-0 place-items-center rounded-full border-2 transition-colors", on ? "border-brand bg-brand text-white" : "border-line")} aria-hidden>{on && <Check className="size-4" strokeWidth={3} />}</span>
                      </button>
                    );
                  })}
                </div>
                {(errors.sub_brand_id || subBrands.isError) && <p role="alert" className="mt-2 flex items-center gap-1.5 text-sm font-medium text-danger"><CircleAlert className="size-4" aria-hidden />{errors.sub_brand_id?.message ?? "Could not load sub-brands"}</p>}
              </div>
            )} />
            {chosen && <p className="flex items-center gap-2 text-sm text-muted-foreground" aria-live="polite"><UserRound className="size-4 shrink-0 text-brand" aria-hidden />A manager from {chosen.name} will meet you.</p>}
          </Step>

          <Step n={2} title="Your details">
            <Input large icon={User} label="Full name" placeholder="e.g. Rahul Patel" autoComplete="name" error={errors.full_name?.message} {...register("full_name")} />
            <Input large icon={Phone} label="Phone number" type="tel" inputMode="tel" placeholder="+91 98765 43210" autoComplete="tel" error={errors.phone?.message} {...register("phone")} />
            <Input large icon={Mail} label="Email address" type="email" inputMode="email" placeholder="name@example.com" autoComplete="email" error={errors.email?.message} {...register("email")} />
            <Controller control={control} name="photo_id" render={({ field }) => (
              <PhotoUpload label="Photo" hint="Helps the team recognise you at reception." onChange={field.onChange} onBusyChange={setUploading}
                upload={async (blob) => (await api.post<{ data: { photo_id: string } }>("/public/photos", blob, { headers: { "Content-Type": blob.type } })).data.data.photo_id} />
            )} />
          </Step>

          <Step n={3} title="Why are you visiting?">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Common reasons">
              {REASONS.map((r) => {
                const on = reason === r;
                return (
                  <button key={r} type="button" aria-pressed={on} onClick={() => setValue("reason", r, { shouldValidate: true })}
                    className={cn("min-h-11 cursor-pointer rounded-full border px-4 text-sm font-medium transition-colors",
                      on ? "border-brand bg-tint text-deep" : "border-line bg-card text-ink hover:border-blush hover:bg-tint/40")}>{r}</button>
                );
              })}
            </div>
            <Textarea label="Reason for visit" placeholder="Pick one above or type your own" maxLength={500} rows={2}
              error={errors.reason?.message} {...register("reason")} />
          </Step>

          {formError && <Alert tone="error">{formError}</Alert>}
          <div className="sticky bottom-3 -mx-1 space-y-3 rounded-2xl bg-card/90 p-1 backdrop-blur">
            <Button type="submit" size="lg" loading={submit.isPending} disabled={uploading} className="w-full">{uploading ? "Uploading photo…" : "Check in"}</Button>
            <p className="text-center text-xs text-muted-foreground"><ShieldCheck className="mr-1 inline size-3.5 align-text-bottom" aria-hidden />Your details are only shared with the team you're visiting.</p>
          </div>
        </form>
      </Card>
    </div>
  );
}

const REASONS = ["Meeting", "Interview", "Delivery", "Enquiry", "Other"];

/** Numbered section so the visitor always knows where they are. */
function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4" aria-labelledby={`step-${n}`}>
      <h2 id={`step-${n}`} className="flex items-center gap-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-ink font-display text-sm font-bold text-ground" aria-hidden>{n}</span>{title}
      </h2>
      <div className="flex flex-col gap-4">{children}</div>
    </section>
  );
}

const RESET_SECONDS = 30;

/** Confirmation. Resets itself after a countdown so the next visitor never sees the previous one's details. */
function Done({ lead, onNext }: { lead: Lead; onNext(): void }) {
  const toast = useToast();
  const [left, setLeft] = useState(RESET_SECONDS);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    if (left <= 0) { onNext(); return; }
    const t = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [left, paused, onNext]);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Card>
        <div className="bg-hero px-6 py-10 text-center text-white sm:px-8">
          <span className="mx-auto grid size-16 place-items-center rounded-full bg-white/15 ring-1 ring-white/30 ring-inset"><CheckCircle2 className="size-9" aria-hidden /></span>
          <h1 className="mt-4 text-balance text-white">
            {lead.already_checked_in ? `You're already checked in, ${lead.full_name.split(" ")[0]}` : lead.repeat_count ? `Welcome back, ${lead.full_name.split(" ")[0]}` : `You're checked in, ${lead.full_name.split(" ")[0]}`}</h1>
          <p className="mt-2 text-hero-soft">
            {lead.already_checked_in ? `We found your check-in from a moment ago, so we haven't made a second one. ${lead.assigned_manager.full_name} already knows you're here.`
              : `${lead.assigned_manager.full_name} has been notified and will meet you shortly.`}</p>
        </div>
        <div className="space-y-6 p-6 sm:p-8">
          <div className="flex items-center gap-4 rounded-2xl border border-blush bg-tint p-4">
            {lead.has_photo ? <img src={`/api/v1/leads/${lead.id}/photo`} alt="" className="size-12 shrink-0 rounded-full object-cover" /> : <Avatar name={lead.assigned_manager.full_name} large />}
            <div className="leading-snug"><p className="text-xs text-muted-foreground">You'll be met by</p><p className="font-display text-base font-bold">{lead.assigned_manager.full_name}</p>
              <p className="text-sm text-muted-foreground">{lead.sub_brand.name} · {lead.brand.name}</p></div>
          </div>
          <dl className="divide-y divide-line text-sm">
            <Row k="Visiting" v={lead.sub_brand.name} />
            <Row k="Reason for visit" v={lead.reason} />
            <Row k="Reference" v={
              <button onClick={() => { navigator.clipboard?.writeText(lead.id); toast.success("Reference copied"); }} className="btn btn-ghost btn-sm tabular-nums" title="Copy full reference">
                {lead.id.slice(0, 8).toUpperCase()}<Copy className="size-4" aria-hidden />
              </button>} />
          </dl>
          <div className="space-y-3">
            <Button autoFocus onClick={onNext} size="lg" className="w-full">Check in another visitor</Button>
            <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground" aria-live="off">
              <span>{paused ? "Paused" : `This screen clears in ${left}s to protect your details`}</span>
              <button type="button" onClick={() => { setPaused((p) => !p); if (paused) setLeft(RESET_SECONDS); }} className="font-medium text-brand hover:underline">{paused ? "Resume" : "Keep open"}</button>
            </div>
            <div className="h-1 overflow-hidden rounded-full bg-ground" aria-hidden><div className="h-full rounded-full bg-brand transition-[width] duration-1000 ease-linear" style={{ width: paused ? "100%" : `${(left / RESET_SECONDS) * 100}%` }} /></div>
          </div>
        </div>
      </Card>
    </div>
  );
}

const Avatar = ({ name, large }: { name: string; large?: boolean }) =>
  <span className={`grid shrink-0 place-items-center rounded-full bg-white font-display font-bold text-deep ring-1 ring-blush ring-inset ${large ? "size-12 text-base" : "size-6 text-xs"}`}>{initials(name)}</span>;

const Row = ({ k, v }: { k: string; v: React.ReactNode }) => (
  <div className="flex items-center justify-between gap-4 py-4"><dt className="text-muted-foreground">{k}</dt><dd className="max-w-[60%] text-right font-medium">{v}</dd></div>
);
