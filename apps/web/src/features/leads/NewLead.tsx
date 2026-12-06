import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, Copy, Layers, Mail, Phone, User } from "lucide-react";
import { useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { Button, Card, Combobox, Input, PhotoUpload, Skeleton, Textarea, useToast } from "../../components/ui";
import { api, ApiError, get } from "../../lib/api";
import { initials } from "../../lib/utils";
import type { AssigneePreview, Lead, SubBrand } from "../../types/api";

const schema = z.object({
  full_name: z.string().trim().min(2, "Enter the visitor's full name").max(200),
  email: z.string().trim().email("Enter a valid email address"),
  phone: z.string().trim().min(7, "Enter a valid phone number").max(32),
  sub_brand_id: z.string().min(1, "Select a sub-brand"),
  photo_id: z.string().optional(),
  reason: z.string().trim().min(3, "Tell us why you are visiting").max(500, "Keep it under 500 characters"),
});
type Form = z.infer<typeof schema>;
const empty: Form = { full_name: "", email: "", phone: "", sub_brand_id: "", reason: "", photo_id: "" };

export default function NewLead() {
  const toast = useToast();
  const [created, setCreated] = useState<Lead | null>(null);
  const [formError, setFormError] = useState(""); const [uploading, setUploading] = useState(false);
  // One key per submission attempt: retries/double-clicks reuse it, a new lead gets a fresh one.
  const idemKey = useRef(crypto.randomUUID());

  const { register, handleSubmit, control, watch, reset, setError, setFocus, formState: { errors } } =
    useForm<Form>({ resolver: zodResolver(schema), defaultValues: empty });

  const subBrands = useQuery({ queryKey: ["public-sub-brands"], queryFn: () => get<SubBrand[]>("/public/sub-brands") });
  const subBrandId = watch("sub_brand_id");
  const preview = useQuery({
    queryKey: ["assignee", subBrandId], enabled: !!subBrandId,
    queryFn: () => get<AssigneePreview>(`/public/sub-brands/${subBrandId}/assignee`),
  });

  const submit = useMutation({
    mutationFn: async ({ photo_id, ...v }: Form) =>
      (await api.post<{ data: Lead }>("/leads", photo_id ? { ...v, photo_id } : v, { headers: { "Idempotency-Key": idemKey.current } })).data.data,
    onSuccess: setCreated,
    onError: (e: ApiError) => {
      setFormError("");
      const fieldErrs = Object.entries(e.fields);
      if (fieldErrs.length) fieldErrs.forEach(([f, m]) => setError(f as keyof Form, { message: m }));
      else { setFormError(e.message); toast.error(e.message); }
    },
  });

  const another = () => {
    idemKey.current = crypto.randomUUID();
    reset(empty); setCreated(null); setFormError("");
    setTimeout(() => setFocus("full_name"), 0);
  };

  if (created) {
    return (
      <Card className="mx-auto max-w-xl overflow-hidden">
        <div className="bg-accent px-6 py-8 text-center">
          <CheckCircle2 className="mx-auto size-14 text-primary" aria-hidden />
          <h1 className="mt-3 text-2xl font-semibold tracking-tight">Checked in successfully</h1>
          <p className="mt-1 text-sm text-muted-foreground">{created.full_name} has been routed to {created.assigned_manager.full_name}.</p>
        </div>
        <dl className="divide-y px-6 text-sm">
          {created.has_photo && <div className="flex justify-center py-4"><img src={`/api/v1/leads/${created.id}/photo`} alt="" className="size-20 rounded-full object-cover" /></div>}
          <Row k="Assigned manager" v={<span className="flex items-center gap-2"><Avatar name={created.assigned_manager.full_name} />{created.assigned_manager.full_name}</span>} />
          <Row k="Sub-brand" v={`${created.sub_brand.name} · ${created.brand.name}`} />
          <Row k="Reason for visit" v={created.reason} />
          <Row k="Reference" v={
            <button onClick={() => { navigator.clipboard?.writeText(created.id); toast.success("Reference copied"); }}
              className="inline-flex items-center gap-1.5 font-mono text-xs hover:text-primary" title="Copy full reference">
              {created.id.slice(0, 8).toUpperCase()}<Copy className="size-3" aria-hidden />
            </button>} />
        </dl>
        <div className="p-6"><Button autoFocus onClick={another} size="lg" className="w-full">Check in another visitor</Button></div>
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-xl">
      <div className="mb-6 text-center">
        <h1 className="text-3xl font-semibold tracking-tight">Welcome - let's get you checked in</h1>
        <p className="mt-2 text-muted-foreground">Takes a few seconds. We'll let the right person know you're here.</p>
      </div>
      <Card className="p-6 sm:p-8">
        <form onSubmit={handleSubmit((v) => !submit.isPending && submit.mutate(v))} noValidate className="space-y-6">
          <fieldset className="space-y-4">
            <legend className="sr-only">Your details</legend>
            <Input large icon={User} label="Full name" placeholder="e.g. Rahul Patel" autoFocus autoComplete="off" error={errors.full_name?.message} {...register("full_name")} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input large icon={Mail} label="Email address" type="email" inputMode="email" placeholder="name@example.com" autoComplete="off" error={errors.email?.message} {...register("email")} />
              <Input large icon={Phone} label="Phone number" type="tel" inputMode="tel" placeholder="+91 98765 43210" autoComplete="off" error={errors.phone?.message} {...register("phone")} />
            </div>
            <Controller control={control} name="photo_id" render={({ field }) => (
              <PhotoUpload label="Visitor photo" hint="Helps the team recognise you at reception." onChange={field.onChange} onBusyChange={setUploading}
                upload={async (blob) => (await api.post<{ data: { photo_id: string } }>("/public/photos", blob, { headers: { "Content-Type": blob.type } })).data.data.photo_id} />
            )} />
          </fieldset>

          <div className="flex items-center gap-3 text-xs font-medium uppercase tracking-wide text-muted-foreground" aria-hidden>
            <span className="h-px flex-1 bg-border" />Who are you here to see?<span className="h-px flex-1 bg-border" />
          </div>

          <fieldset className="space-y-3">
            <legend className="sr-only">Who you're visiting</legend>
            <Controller control={control} name="sub_brand_id" render={({ field }) => (
              <Combobox label="Sub-brand" size="lg" icon={Layers} searchable value={field.value} onChange={field.onChange} loading={subBrands.isLoading}
                placeholder={subBrands.isLoading ? "Loading sub-brands…" : "Search sub-brand or brand"} searchPlaceholder="Search sub-brand or brand" emptyText="No matching sub-brands"
                options={subBrands.data?.map((s) => ({ value: s.id, label: s.name, group: s.brand.name, display: `${s.name} - ${s.brand.name}` })) ?? []}
                error={errors.sub_brand_id?.message ?? (subBrands.isError ? "Could not load sub-brands" : undefined)} />
            )} />
            {subBrandId && (
              <div className="flex items-center gap-3 rounded-lg border-l-4 border-primary bg-accent/60 py-3 pl-4 pr-3" aria-live="polite">
                {preview.isLoading ? <Skeleton className="h-10 w-full" /> : preview.data ? (
                  <>
                    <Avatar name={preview.data.assigned_manager.full_name} large />
                    <div className="text-sm leading-snug">
                      <p className="text-xs text-muted-foreground">You'll be met by</p>
                      <p className="text-base font-semibold">{preview.data.assigned_manager.full_name}</p>
                      <p className="text-muted-foreground">{preview.data.sub_brand.name} · {preview.data.brand.name}</p>
                    </div>
                  </>
                ) : <span className="text-sm font-medium text-destructive">{(preview.error as Error)?.message ?? "Assignment unavailable"}</span>}
              </div>
            )}
          </fieldset>

          <Textarea label="Reason for visit" placeholder="e.g. Discuss a project, collect a delivery, interview…" maxLength={500}
            error={errors.reason?.message} {...register("reason")} />

          {formError && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{formError}</p>}
          <div>
            <Button type="submit" size="lg" loading={submit.isPending} disabled={uploading} className="h-14 w-full text-base">Check in<ArrowRight className="size-5" /></Button>
            <p className="mt-3 text-center text-xs text-muted-foreground">All fields are required.</p>
          </div>
        </form>
      </Card>
    </div>
  );
}

const Avatar = ({ name, large }: { name: string; large?: boolean }) =>
  <span className={`grid shrink-0 place-items-center rounded-full bg-primary font-semibold text-primary-foreground ${large ? "size-12 text-base" : "size-6 text-[10px]"}`}>{initials(name)}</span>;

const Row = ({ k, v }: { k: string; v: React.ReactNode }) => (
  <div className="flex items-center justify-between gap-4 py-3.5"><dt className="text-muted-foreground">{k}</dt><dd className="font-medium">{v}</dd></div>
);
