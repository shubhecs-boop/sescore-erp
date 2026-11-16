import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";

interface MemberRow { id: string; user_id: string; role: "owner" | "admin" | "member"; }
interface ProfileLite { id: string; full_name: string | null; email: string | null; avatar_url: string | null; }

export function GroupMembersSheet({ conversationId, onClose, onChanged }: { conversationId: string; onClose: () => void; onChanged: () => void }) {
  const { user, hasRole } = useAuth();
  const [rows, setRows] = useState<MemberRow[]>([]);
  const [profiles, setProfiles] = useState<Record<string, ProfileLite>>({});
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState("");
  const [pool, setPool] = useState<ProfileLite[]>([]);

  const myRow = rows.find((r) => r.user_id === user?.id);
  const canManage = !!myRow && (myRow.role === "owner" || myRow.role === "admin") || hasRole("super_admin");

  const load = async () => {
    const { data: m } = await supabase.from("chat_members").select("id, user_id, role").eq("conversation_id", conversationId);
    setRows((m ?? []) as MemberRow[]);
    const ids = (m ?? []).map((r) => r.user_id);
    if (ids.length) {
      const { data: profs } = await supabase.from("profiles").select("id, full_name, email, avatar_url").in("id", ids);
      const map: Record<string, ProfileLite> = {};
      (profs ?? []).forEach((p) => { map[p.id] = p as ProfileLite; });
      setProfiles(map);
    }
  };

  useEffect(() => { void load(); /* eslint-disable-next-line */ }, [conversationId]);

  useEffect(() => {
    if (!adding) return;
    void supabase.from("profiles").select("id, full_name, email, avatar_url").order("full_name").limit(500)
      .then(({ data }) => setPool((data ?? []) as ProfileLite[]));
  }, [adding]);

  const add = async (uid: string) => {
    const { error } = await supabase.from("chat_members").insert({ conversation_id: conversationId, user_id: uid, role: "member" });
    if (error) { toast.error(error.message); return; }
    toast.success("Added");
    await load();
    onChanged();
  };

  const remove = async (rowId: string) => {
    const { error } = await supabase.from("chat_members").delete().eq("id", rowId);
    if (error) { toast.error(error.message); return; }
    await load();
    onChanged();
  };

  const present = new Set(rows.map((r) => r.user_id));
  const candidates = pool.filter((p) => !present.has(p.id) && (!search || (p.full_name ?? "").toLowerCase().includes(search.toLowerCase()) || (p.email ?? "").toLowerCase().includes(search.toLowerCase())));

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-[380px] sm:w-[420px] flex flex-col">
        <SheetHeader>
          <SheetTitle>Members ({rows.length})</SheetTitle>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto -mx-6 px-6">
          <ul className="divide-y">
            {rows.map((r) => {
              const p = profiles[r.user_id];
              return (
                <li key={r.id} className="flex items-center gap-3 py-2">
                  <Avatar className="h-8 w-8">
                    {p?.avatar_url && <AvatarImage src={p.avatar_url} />}
                    <AvatarFallback className="text-xs">{(p?.full_name ?? "?").slice(0, 2).toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm truncate">{p?.full_name ?? p?.email ?? r.user_id.slice(0, 8)}</p>
                    <p className="text-xs text-muted-foreground truncate">{p?.email}</p>
                  </div>
                  <Badge variant="outline" className="text-[10px]">{r.role}</Badge>
                  {canManage && r.role !== "owner" && r.user_id !== user?.id && (
                    <Button variant="ghost" size="icon" onClick={() => remove(r.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
        {canManage && (
          <div className="border-t pt-3 space-y-2">
            {!adding ? (
              <Button variant="outline" className="w-full" onClick={() => setAdding(true)}>
                <UserPlus className="h-4 w-4 mr-2" /> Add members
              </Button>
            ) : (
              <>
                <Input placeholder="Search…" value={search} onChange={(e) => setSearch(e.target.value)} />
                <div className="max-h-48 overflow-y-auto rounded border divide-y">
                  {candidates.map((p) => (
                    <button key={p.id} type="button" onClick={() => add(p.id)} className="flex items-center gap-2 w-full px-3 py-2 text-left text-sm hover:bg-muted/50">
                      <Avatar className="h-6 w-6"><AvatarFallback className="text-[10px]">{(p.full_name ?? "?").slice(0, 2).toUpperCase()}</AvatarFallback></Avatar>
                      <span className="flex-1 truncate">{p.full_name ?? p.email}</span>
                    </button>
                  ))}
                  {candidates.length === 0 && <p className="p-3 text-xs text-muted-foreground">No matches</p>}
                </div>
                <Button variant="ghost" size="sm" onClick={() => setAdding(false)}>Done</Button>
              </>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
