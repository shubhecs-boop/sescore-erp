import { useState } from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";

type Mode = "submit" | "approved" | "rejected" | "changes_requested";

const META: Record<Mode, { title: string; cta: string; required: boolean; placeholder: string }> = {
  submit:            { title: "Send for accounts review",     cta: "Submit",          required: false, placeholder: "Optional context for accounts…" },
  approved:          { title: "Approve variance",             cta: "Approve",         required: false, placeholder: "Optional approval note…" },
  rejected:          { title: "Reject variance",              cta: "Reject",          required: true,  placeholder: "Reason for rejection (required)" },
  changes_requested: { title: "Request corrections",          cta: "Request changes", required: true,  placeholder: "What needs to be corrected? (required)" },
};

export function VarianceDecisionDialog({
  open, onOpenChange, mode, onConfirm, busy,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  mode: Mode;
  onConfirm: (note: string) => Promise<void> | void;
  busy?: boolean;
}) {
  const [note, setNote] = useState("");
  const meta = META[mode];

  const handle = async () => {
    if (meta.required && !note.trim()) return;
    await onConfirm(note.trim());
    setNote("");
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) setNote(""); onOpenChange(v); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{meta.title}</DialogTitle>
          <DialogDescription>
            Notes are saved to the audit trail and visible to the requester.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="variance-note">Note {meta.required && <span className="text-destructive">*</span>}</Label>
          <Textarea
            id="variance-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={meta.placeholder}
            rows={4}
          />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>Cancel</Button>
          <Button
            onClick={handle}
            disabled={busy || (meta.required && !note.trim())}
            variant={mode === "rejected" ? "destructive" : "default"}
          >
            {busy ? "Saving…" : meta.cta}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
