import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button, Dialog, Input, Textarea, useToast } from "../../components/ui";
import { api, ApiError } from "../../lib/api";
import type { Brand } from "../../types/api";

/** Create (`"new"`) or edit a brand. */
export function BrandDialog({ target, onClose }: { target: Brand | "new" | null; onClose(): void }) {
  const qc = useQueryClient(); const toast = useToast();
  const brand = target && target !== "new" ? target : null;
  const [name, setName] = useState(""); const [desc, setDesc] = useState(""); const [err, setErr] = useState("");
  const [seed, setSeed] = useState<typeof target>(null);
  if (seed !== target) { setSeed(target); setName(brand?.name ?? ""); setDesc(brand?.description ?? ""); setErr(""); }

  const save = useMutation({
    mutationFn: () => brand ? api.patch(`/brands/${brand.id}`, { name, description: desc || null }) : api.post("/brands", { name, description: desc || null }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["brands"] }); toast.success(brand ? "Brand updated" : "Brand created"); onClose(); },
    onError: (e: ApiError) => setErr(e.fields.name ?? e.message),
  });
  return (
    <Dialog open={!!target} onClose={onClose} title={brand ? "Edit brand" : "New brand"}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} required autoFocus error={err} hint="Names are unique, ignoring capitalisation." />
        <Textarea label="Description" value={desc} onChange={(e) => setDesc(e.target.value)} />
        <div className="flex justify-end gap-2 pt-2"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" loading={save.isPending}>Save</Button></div>
      </form>
    </Dialog>
  );
}
