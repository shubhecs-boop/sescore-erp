import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { MessageSquarePlus, Users, Search, ShieldAlert } from "lucide-react";
import { NewChatDialog } from "./NewChatDialog";
import { cn } from "@/lib/utils";

interface ConvRow {
  id: string;
  type: "direct" | "group";
  name: string | null;
  avatar_url: string | null;
  last_message_at: string;
}
interface MemberRow { conversation_id: string; user_id: string; last_read_at: string; }
interface MsgPreview { conversation_id: string; body: string | null; kind: string; created_at: string; sender_id: string; }

export function ConversationList() {
  const { user, hasRole } = useAuth();
  const params = useParams({ strict: false }) as { conversationId?: string };
  const activeId = params.conversationId;
  const [search, setSearch] = useState("");
  const [convs, setConvs] = useState<ConvRow[]>([]);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [previews, setPreviews] = useState<Record<string, MsgPreview>>({});
  const [profiles, setProfiles] = useState<Record<string, { full_name: string | null; avatar_url: string | null }>>({});
  const [openNew, setOpenNew] = useState<"direct" | "group" | null>(null);

  const canCreateGroup = hasRole(["super_admin", "admin", "hr", "accounts"]);

  const load = async () => {
    if (!user) return;
    const { data: mine } = await supabase
      .from("chat_members")
      .select("conversation_id, last_read_at, user_id")
      .eq("user_id", user.id);
    const ids = (mine ?? []).map((m) => m.conversation_id);
    if (ids.length === 0) { setConvs([]); setMembers([]); setPreviews({}); return; }

    const [{ data: c }, { data: allMembers }, { data: msgs }] = await Promise.all([
      supabase.from("chat_conversations").select("id, type, name, avatar_url, last_message_at").in("id", ids).order("last_message_at", { ascending: false }),
      supabase.from("chat_members").select("conversation_id, user_id, last_read_at").in("conversation_id", ids),
      supabase.from("chat_messages").select("conversation_id, body, kind, created_at, sender_id").in("conversation_id", ids).order("created_at", { ascending: false }).limit(500),
    ]);
    setConvs((c ?? []) as ConvRow[]);
    setMembers((allMembers ?? []) as MemberRow[]);

    const prev: Record<string, MsgPreview> = {};
    (msgs ?? []).forEach((m) => { if (!prev[m.conversation_id]) prev[m.conversation_id] = m as MsgPreview; });
    setPreviews(prev);

    // Resolve names for direct chat counterparties
    const otherIds = new Set<string>();
    (allMembers ?? []).forEach((m) => { if (m.user_id !== user.id) otherIds.add(m.user_id); });
    if (otherIds.size > 0) {
      const { data: profs } = await supabase.from("profiles").select("id, full_name, avatar_url").in("id", Array.from(otherIds));
      const map: typeof profiles = {};
      (profs ?? []).forEach((p) => { map[p.id] = { full_name: p.full_name, avatar_url: p.avatar_url }; });
      setProfiles(map);
    }
  };

  useEffect(() => { void load(); }, [user?.id]);

  useEffect(() => {
    if (!user) return;
    const ch = supabase
      .channel(`chat-list-${user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_messages" }, () => void load())
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_conversations" }, () => void load())
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_members" }, () => void load())
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const enriched = useMemo(() => {
    return convs.map((c) => {
      const myRow = members.find((m) => m.conversation_id === c.id && m.user_id === user?.id);
      const memberCount = members.filter((m) => m.conversation_id === c.id).length;
      let title = c.name ?? "(unnamed)";
      let avatarUrl: string | null = c.avatar_url;
      if (c.type === "direct") {
        const other = members.find((m) => m.conversation_id === c.id && m.user_id !== user?.id);
        if (other) {
          const p = profiles[other.user_id];
          title = p?.full_name ?? "Direct chat";
          avatarUrl = p?.avatar_url ?? null;
        }
      }
      const preview = previews[c.id];
      const unread = preview && myRow && new Date(preview.created_at) > new Date(myRow.last_read_at) && preview.sender_id !== user?.id;
      return { ...c, title, avatarUrl, memberCount, preview, unread };
    }).filter((c) => !search || c.title.toLowerCase().includes(search.toLowerCase()));
  }, [convs, members, profiles, previews, user?.id, search]);

  return (
    <div className="flex h-full flex-col border-r bg-card">
      <div className="border-b p-3 flex items-center gap-2">
        <h2 className="text-sm font-semibold flex-1">Chats</h2>
        <Button size="icon" variant="ghost" onClick={() => setOpenNew("direct")} title="New chat">
          <MessageSquarePlus className="h-4 w-4" />
        </Button>
        {canCreateGroup && (
          <Button size="icon" variant="ghost" onClick={() => setOpenNew("group")} title="New group">
            <Users className="h-4 w-4" />
          </Button>
        )}
      </div>
      <div className="p-2 border-b">
        <div className="relative">
          <Search className="absolute left-2 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <Input className="pl-7 h-8 text-sm" placeholder="Search chats" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>
      <ScrollArea className="flex-1">
        {enriched.length === 0 && (
          <p className="p-6 text-sm text-muted-foreground text-center">No chats yet. Start a conversation.</p>
        )}
        <ul className="py-1">
          {enriched.map((c) => (
            <li key={c.id}>
              <Link
                to="/chat/$conversationId"
                params={{ conversationId: c.id }}
                className={cn(
                  "flex items-center gap-3 px-3 py-2 hover:bg-muted/50",
                  activeId === c.id && "bg-muted"
                )}
              >
                <Avatar className="h-9 w-9">
                  {c.avatarUrl && <AvatarImage src={c.avatarUrl} />}
                  <AvatarFallback>{c.title.slice(0, 2).toUpperCase()}</AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium">{c.title}</span>
                    {c.type === "group" && <Badge variant="outline" className="h-4 px-1 text-[10px]">{c.memberCount}</Badge>}
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {c.preview ? (c.preview.kind === "text" ? c.preview.body : c.preview.kind === "voice" ? "🎤 Voice note" : c.preview.kind === "image" ? "📷 Photo" : "—") : "No messages yet"}
                  </p>
                </div>
                {c.unread && <span className="h-2 w-2 rounded-full bg-primary" />}
              </Link>
            </li>
          ))}
        </ul>
      </ScrollArea>
      {hasRole("super_admin") && (
        <Link to="/chat/admin" className="border-t p-3 text-xs text-muted-foreground hover:bg-muted/50 flex items-center gap-2">
          <ShieldAlert className="h-3.5 w-3.5" /> Audit all conversations
        </Link>
      )}
      {openNew && <NewChatDialog mode={openNew} onClose={() => setOpenNew(null)} onCreated={() => { setOpenNew(null); void load(); }} />}
    </div>
  );
}
