import { useState } from "react";
import { useSignedUrl } from "@/hooks/use-signed-url";
import { Dialog, DialogContent } from "@/components/ui/dialog";

export function ImageMessage({ path }: { path: string }) {
  const url = useSignedUrl(path);
  const [open, setOpen] = useState(false);
  if (!url) return <div className="h-40 w-40 bg-muted animate-pulse rounded" />;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="block">
        <img src={url} alt="attachment" className="max-h-60 max-w-[260px] rounded object-cover" />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl">
          <img src={url} alt="attachment" className="w-full h-auto" />
        </DialogContent>
      </Dialog>
    </>
  );
}
