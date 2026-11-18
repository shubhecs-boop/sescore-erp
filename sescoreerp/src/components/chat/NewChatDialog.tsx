import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { createChatConversation } from "@/lib/chat.functions";

interface ProfileLite { id: string; full_name: string | null; email: string | null; }

export function NewChatDialog({ mode, onClose, onCreated }: { mode: "direct" | "group"; onClose: () => void; onCreated: (id: string) => void }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const createConversation = useServerFn(createChatConversation);
  // A double-click fires create() twice before `busy` re-renders the button,
  // which made two direct chats with the same person.
  const creatingRef = useRef(false);
  const [people, setPeople] = useState<ProfileLite[]>([]);
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void supabase.from("profiles").select("id, full_name, email").order("full_name").limit(500)
      .then(({ data }) => setPeople(((data ?? []) as ProfileLite[]).filter((p) => p.id !== user?.id)));
  }, [user?.id]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return people.filter((p) => !q || (p.full_name ?? "").toLowerCase().includes(q) || (p.email ?? "").toLowerCase().includes(q));
  }, [people, search]);

  const toggle = (id: string) => {
    setPicked((s) => {
      const n = new Set(s);
      if (mode === "direct") { n.clear(); n.add(id); }
      else if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  };

  const create = async () => {
    if (!user) return;
    if (picked.size === 0) { toast.error("Pick at least one person"); return; }
    if (mode === "group" && !name.trim()) { toast.error("Group name required"); return; }
    if (creatingRef.current) return;
    creatingRef.current = true;
    setBusy(true);
    try {
      // Created server-side: RLS blocks the creator from adding members before
      // they are a member themselves (see chat.functions.ts).
      const r = await createConversation({ data: { type: mode, name: mode === "group" ? name.trim() : null, member_ids: Array.from(picked) } });
      navigate({ to: "/chat/$conversationId", params: { conversationId: r.id } });
      onCreated(r.id);
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to create chat");
    } finally {
      creatingRef.current = false;
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{mode === "direct" ? "New chat" : "New group"}</DialogTitle>
        </DialogHeader>
        {mode === "group" && (
          <div className="space-y-1">
            <Label>Group name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
          </div>
        )}
        <div className="space-y-1">
          <Label>{mode === "direct" ? "Pick a colleague" : "Add members"}</Label>
          <Input placeholder="Search by name or email" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <ScrollArea className="h-64 rounded border">
          <ul className="divide-y">
            {filtered.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-3 py-2">
                <Checkbox checked={picked.has(p.id)} onCheckedChange={() => toggle(p.id)} />
                <div className="min-w-0">
                  <p className="text-sm truncate">{p.full_name ?? p.email}</p>
                  <p className="text-xs text-muted-foreground truncate">{p.email}</p>
                </div>
              </li>
            ))}
            {filtered.length === 0 && <li className="p-4 text-sm text-muted-foreground">No matches</li>}
          </ul>
        </ScrollArea>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button disabled={busy} onClick={create}>{mode === "direct" ? "Start chat" : "Create group"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
