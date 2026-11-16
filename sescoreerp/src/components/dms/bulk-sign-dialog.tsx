import { useRef, useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { addBulkSignatures } from "@/lib/dms.functions";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";

type Props = {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  documentIds: string[];
  onDone?: () => void;
};

export function BulkSignDialog({ open, onOpenChange, documentIds, onDone }: Props) {
  const { profile, user } = useAuth();
  const qc = useQueryClient();
  const sign = useServerFn(addBulkSignatures);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("");
  const [notes, setNotes] = useState("");
  const [mode, setMode] = useState<"typed" | "drawn">("typed");
  const [typed, setTyped] = useState("");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef(false);

  useEffect(() => {
    if (open) {
      setName(profile?.full_name ?? "");
      setEmail(user?.email ?? "");
      setRole("");
      setNotes("");
      setTyped(profile?.full_name ?? "");
    }
  }, [open, profile, user]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
  }, [open, mode]);

  function pos(e: React.PointerEvent) {
    const c = canvasRef.current!;
    const r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * c.width) / r.width, y: ((e.clientY - r.top) * c.height) / r.height };
  }
  function start(e: React.PointerEvent) {
    drawing.current = true;
    const ctx = canvasRef.current!.getContext("2d")!;
    const p = pos(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  }
  function move(e: React.PointerEvent) {
    if (!drawing.current) return;
    const ctx = canvasRef.current!.getContext("2d")!;
    const p = pos(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }
  function end() { drawing.current = false; }
  function clearCanvas() {
    const c = canvasRef.current!;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
  }

  function buildSignatureData() {
    if (mode === "drawn") return canvasRef.current!.toDataURL("image/png");
    const c = document.createElement("canvas");
    c.width = 600; c.height = 160;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = "#0f172a"; ctx.font = "italic 56px 'Brush Script MT', cursive";
    ctx.fillText(typed || name || "Signature", 20, 100);
    return c.toDataURL("image/png");
  }

  const m = useMutation({
    mutationFn: async () => {
      const signature_data = buildSignatureData();
      return sign({
        data: {
          document_ids: documentIds,
          signer_name: name.trim(),
          signer_email: email.trim() || null,
          signer_role: role.trim() || null,
          signature_type: mode,
          signature_data,
          notes: notes.trim() || null,
        },
      });
    },
    onSuccess: (res: any) => {
      toast.success(`Signed ${res?.count ?? documentIds.length} documents`);
      qc.invalidateQueries({ queryKey: ["doc-signatures"] });
      onOpenChange(false);
      onDone?.();
    },
    onError: (e: any) => toast.error(e?.message ?? "Bulk sign failed"),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Bulk sign {documentIds.length} document{documentIds.length === 1 ? "" : "s"}</DialogTitle>
          <DialogDescription>Your signature will be applied to each selected document's current version.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Name</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
            <div><Label>Role</Label><Input value={role} onChange={(e) => setRole(e.target.value)} placeholder="e.g. PM" /></div>
          </div>
          <div><Label>Email</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>

          <Tabs value={mode} onValueChange={(v) => setMode(v as "typed" | "drawn")}>
            <TabsList className="grid grid-cols-2">
              <TabsTrigger value="typed">Type</TabsTrigger>
              <TabsTrigger value="drawn">Draw</TabsTrigger>
            </TabsList>
            <TabsContent value="typed" className="space-y-2">
              <Input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Type your name" />
              <div className="h-20 border rounded-md flex items-center px-3 bg-white text-3xl italic text-slate-900" style={{ fontFamily: "'Brush Script MT', cursive" }}>
                {typed || "Preview"}
              </div>
            </TabsContent>
            <TabsContent value="drawn" className="space-y-2">
              <canvas
                ref={canvasRef}
                width={600}
                height={180}
                className="border rounded-md w-full bg-white touch-none"
                onPointerDown={start}
                onPointerMove={move}
                onPointerUp={end}
                onPointerLeave={end}
              />
              <Button variant="outline" size="sm" onClick={clearCanvas} type="button">Clear</Button>
            </TabsContent>
          </Tabs>

          <div><Label>Notes (optional)</Label><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={() => m.mutate()} disabled={m.isPending || !name.trim() || documentIds.length === 0}>
            {m.isPending ? "Signing…" : `Sign ${documentIds.length}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
