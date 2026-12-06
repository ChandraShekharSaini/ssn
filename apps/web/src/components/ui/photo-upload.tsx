import { Camera, Loader2, RefreshCw, Trash2, UploadCloud } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { cn } from "../../lib/utils";
import { Button } from "./button";

const MAX_EDGE = 1024;
const ACCEPT = "image/jpeg,image/png,image/webp";

/** Downscale on the device so a 12 MP camera photo becomes a ~100 KB JPEG before it is uploaded. */
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale); canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("encode"))), "image/jpeg", 0.85));
}

type Props = {
  label: string;
  /** Uploads the processed image and resolves to its server id. */
  upload(blob: Blob): Promise<string>;
  onChange(photoId: string): void;
  /** Lets the parent hold the submit button until the upload finishes. */
  onBusyChange?(busy: boolean): void;
  hint?: string;
};

/** Optional image field: click, drag-and-drop or take a photo; shows a preview with replace/remove. */
export function PhotoUpload({ label, upload, onChange, onBusyChange, hint }: Props) {
  const uid = useId();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const clear = () => { setPreview(""); setError(""); onChange(""); if (input.current) input.current.value = ""; };

  async function pick(file: File | undefined) {
    if (!file) return;
    if (!ACCEPT.split(",").includes(file.type)) { setError("Please choose a JPEG, PNG or WebP image."); return; }
    setError(""); setBusy(true); onBusyChange?.(true); onChange("");
    try {
      const blob = await shrink(file);
      setPreview(URL.createObjectURL(blob));
      onChange(await upload(blob));
    } catch (e) {
      setPreview(""); onChange("");
      setError(e instanceof Error && e.message !== "encode" ? e.message : "Couldn't use that image. Try another one.");
    } finally { setBusy(false); onBusyChange?.(false); }
  }

  return (
    <div className="space-y-1.5">
      <span id={`${uid}-l`} className="text-sm font-medium text-foreground">{label} <span className="font-normal text-muted-foreground">(optional)</span></span>
      <input ref={input} id={uid} type="file" accept={ACCEPT} capture="user" className="sr-only" aria-labelledby={`${uid}-l`}
        onChange={(e) => pick(e.target.files?.[0])} />
      {preview ? (
        <div className="flex items-center gap-4 rounded-lg border bg-card p-3">
          <div className="relative size-20 shrink-0 overflow-hidden rounded-lg bg-muted">
            <img src={preview} alt="Selected visitor photo" className={cn("size-full object-cover", busy && "opacity-50")} />
            {busy && <Loader2 className="absolute inset-0 m-auto size-6 animate-spin text-primary" aria-label="Uploading" />}
          </div>
          <div className="flex flex-1 flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}><RefreshCw className="size-4" />Replace</Button>
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={clear}><Trash2 className="size-4" />Remove</Button>
          </div>
        </div>
      ) : (
        <label htmlFor={uid}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files[0]); }}
          className={cn("flex cursor-pointer flex-col items-center gap-1 rounded-lg border-2 border-dashed px-4 py-6 text-center transition hover:border-primary hover:bg-accent/40",
            "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/50", over ? "border-primary bg-accent/60" : "border-input")}>
          {busy ? <Loader2 className="size-6 animate-spin text-primary" aria-label="Uploading" /> : <UploadCloud className="size-6 text-muted-foreground" aria-hidden />}
          <span className="text-sm font-medium">Upload or drop a photo</span>
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Camera className="size-3.5" aria-hidden />or use the camera on a tablet or phone</span>
        </label>
      )}
      {hint && !error && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && <p role="alert" className="text-xs font-medium text-destructive">{error}</p>}
    </div>
  );
}
