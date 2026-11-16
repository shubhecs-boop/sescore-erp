import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Mic, Paperclip, Send, X, Trash2, Users } from "lucide-react";
import { useVoiceRecorder } from "@/hooks/use-voice-recorder";
import { VoicePlayer } from "./VoicePlayer";
import { ImageMessage } from "./ImageMessage";
import { GroupMembersSheet } from "./GroupMembersSheet";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface Conv { id: string; type: "direct" | "group"; name: string | null; avatar_url: string | null; }
interface Msg {
  id: string; conversation_id: string; sender_id: string; kind: "text" | "image" | "voice" | "system";
  body: string | null; attachment_path: string | null; attachment_mime: string | null; attachment_duration_ms: number | null;
  created_at: string; deleted_at: string | null;
}
interface ProfileLite { id: string; full_name: string | null; avatar_url: string | null; }

export function ChatThread({ conversationId, readOnly = false }: { conversationId: string; readOnly?: boolean }) {
  const { user } = useAuth();
  const [conv, setConv] = useState<Conv | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [profiles, setProfiles] = useState<Record<string, ProfileLite>>({});
  const [memberCount, setMemberCount] = useState(0);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [showMembers, setShowMembers] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const recorder = useVoiceRecorder();

  const loadAll = async () => {
    const [{ data: c }, { data: m }, { data: members }] = await Promise.all([
      supabase.from("chat_conversations").select("id, type, name, avatar_url").eq("id", conversationId).maybeSingle(),
      supabase.from("chat_messages").select("*").eq("conversation_id", conversationId).order("created_at", { ascending: true }).limit(500),
      supabase.from("chat_members").select("user_id").eq("conversation_id", conversationId),
    ]);
    setConv(c as Conv | null);
    setMessages((m ?? []) as Msg[]);
    setMemberCount((members ?? []).length);
    const ids = Array.from(new Set([...(m ?? []).map((x) => x.sender_id), ...(members ?? []).map((x) => x.user_id)]));
    if (ids.length) {
      const { data: profs } = await supabase.from("profiles").select("id, full_name, avatar_url").in("id", ids);
      const map: Record<string, ProfileLite> = {};
      (profs ?? []).forEach((p) => { map[p.id] = p as ProfileLite; });
      setProfiles(map);
    }
  };

  useEffect(() => { void loadAll(); /* eslint-disable-next-line */ }, [conversationId]);

  // Mark read on view
  useEffect(() => {
    if (!user || readOnly) return;
    void supabase.from("chat_members")
      .update({ last_read_at: new Date().toISOString() })
      .eq("conversation_id", conversationId).eq("user_id", user.id);
  }, [conversationId, user?.id, messages.length, readOnly]);

  // Realtime
  useEffect(() => {
    const ch = supabase
      .channel(`chat-thread-${conversationId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_messages", filter: `conversation_id=eq.${conversationId}` },
        (payload) => {
          if (payload.eventType === "INSERT") setMessages((prev) => [...prev, payload.new as Msg]);
          else if (payload.eventType === "UPDATE") setMessages((prev) => prev.map((m) => m.id === (payload.new as Msg).id ? (payload.new as Msg) : m));
          else if (payload.eventType === "DELETE") setMessages((prev) => prev.filter((m) => m.id !== (payload.old as Msg).id));
        })
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [conversationId]);

  // Autoscroll
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const send = async (overrides?: Partial<Msg>) => {
    if (!user) return;
    const body = text.trim();
    if (!overrides && !body) return;
    setSending(true);
    try {
      const { error } = await supabase.from("chat_messages").insert({
        conversation_id: conversationId,
        sender_id: user.id,
        kind: "text",
        body,
        ...overrides,
      });
      if (error) throw error;
      if (!overrides) setText("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Send failed");
    } finally {
      setSending(false);
    }
  };

  const handleFile = async (file: File) => {
    if (!user) return;
    const isImage = file.type.startsWith("image/");
    if (!isImage) { toast.error("Only images supported here. Use voice for audio."); return; }
    if (file.size > 10 * 1024 * 1024) { toast.error("Max 10 MB"); return; }
    const ext = file.name.split(".").pop() || "jpg";
    const path = `${conversationId}/${crypto.randomUUID()}.${ext}`;
    const { error: upErr } = await supabase.storage.from("chat-media").upload(path, file, { contentType: file.type });
    if (upErr) { toast.error(upErr.message); return; }
    await send({ kind: "image", body: null, attachment_path: path, attachment_mime: file.type });
  };

  const stopAndSend = async () => {
    const result = await recorder.stop();
    if (!result || !user) return;
    if (result.durationMs < 500) { toast.error("Too short"); return; }
    const path = `${conversationId}/${crypto.randomUUID()}.webm`;
    const { error: upErr } = await supabase.storage.from("chat-media").upload(path, result.blob, { contentType: result.mime });
    if (upErr) { toast.error(upErr.message); return; }
    await send({ kind: "voice", body: null, attachment_path: path, attachment_mime: result.mime, attachment_duration_ms: result.durationMs });
  };

  const deleteMsg = async (id: string) => {
    const { error } = await supabase.from("chat_messages").delete().eq("id", id);
    if (error) toast.error(error.message);
  };

  if (!conv) return <div className="grid h-full place-items-center text-sm text-muted-foreground">Loading…</div>;

  const otherProfile = conv.type === "direct"
    ? Object.values(profiles).find((p) => p.id !== user?.id)
    : null;
  const title = conv.type === "direct" ? (otherProfile?.full_name ?? "Direct chat") : (conv.name ?? "Group");
  const avatarUrl = conv.type === "direct" ? otherProfile?.avatar_url : conv.avatar_url;

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-3 border-b bg-card px-4 py-2.5">
        <Avatar className="h-9 w-9">
          {avatarUrl && <AvatarImage src={avatarUrl} />}
          <AvatarFallback>{title.slice(0, 2).toUpperCase()}</AvatarFallback>
        </Avatar>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold truncate">{title}</p>
          <p className="text-xs text-muted-foreground">{conv.type === "group" ? `${memberCount} members` : "Direct chat"}{readOnly && " · Audit view"}</p>
        </div>
        {conv.type === "group" && (
          <Button variant="ghost" size="icon" onClick={() => setShowMembers(true)} title="Members">
            <Users className="h-4 w-4" />
          </Button>
        )}
      </header>

      <div ref={scrollRef} className="flex-1 overflow-y-auto">
        <div className="flex flex-col gap-2 p-4">
          {messages.map((m, i) => {
            const mine = m.sender_id === user?.id;
            const prof = profiles[m.sender_id];
            const showAvatar = !mine && (i === 0 || messages[i - 1].sender_id !== m.sender_id);
            return (
              <div key={m.id} className={cn("flex gap-2", mine ? "justify-end" : "justify-start")}>
                {!mine && (
                  <div className="w-7 shrink-0">
                    {showAvatar && (
                      <Avatar className="h-7 w-7">
                        {prof?.avatar_url && <AvatarImage src={prof.avatar_url} />}
                        <AvatarFallback className="text-[10px]">{(prof?.full_name ?? "?").slice(0, 2).toUpperCase()}</AvatarFallback>
                      </Avatar>
                    )}
                  </div>
                )}
                <div className={cn(
                  "group max-w-[70%] rounded-2xl px-3 py-2 text-sm shadow-sm",
                  mine ? "bg-primary text-primary-foreground rounded-br-sm" : "bg-card border rounded-bl-sm",
                )}>
                  {!mine && conv.type === "group" && showAvatar && (
                    <p className="text-[11px] font-medium mb-0.5 opacity-70">{prof?.full_name ?? "Member"}</p>
                  )}
                  {m.deleted_at ? (
                    <em className="opacity-60">message deleted</em>
                  ) : m.kind === "text" ? (
                    <p className="whitespace-pre-wrap break-words">{m.body}</p>
                  ) : m.kind === "image" && m.attachment_path ? (
                    <ImageMessage path={m.attachment_path} />
                  ) : m.kind === "voice" && m.attachment_path ? (
                    <VoicePlayer path={m.attachment_path} durationMs={m.attachment_duration_ms} />
                  ) : null}
                  <div className="mt-0.5 flex items-center gap-1 justify-end">
                    <span className={cn("text-[10px]", mine ? "text-primary-foreground/70" : "text-muted-foreground")}>
                      {new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                    {mine && !readOnly && !m.deleted_at && (
                      <button onClick={() => deleteMsg(m.id)} className="opacity-0 group-hover:opacity-100 transition-opacity">
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          {messages.length === 0 && (
            <p className="text-center text-sm text-muted-foreground py-8">No messages yet. Say hi 👋</p>
          )}
        </div>
      </div>

      {!readOnly && (
        <footer className="border-t bg-card p-3">
          {recorder.recording ? (
            <div className="flex items-center gap-3">
              <span className="h-2 w-2 rounded-full bg-destructive animate-pulse" />
              <span className="text-sm tabular-nums">Recording {Math.floor(recorder.elapsedMs / 1000)}s</span>
              <div className="flex-1" />
              <Button variant="ghost" size="icon" onClick={recorder.cancel}><X className="h-4 w-4" /></Button>
              <Button size="icon" onClick={stopAndSend}><Send className="h-4 w-4" /></Button>
            </div>
          ) : (
            <div className="flex items-end gap-2">
              <input
                ref={fileRef} type="file" accept="image/*" className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleFile(f); e.target.value = ""; }}
              />
              <Button variant="ghost" size="icon" onClick={() => fileRef.current?.click()} title="Photo">
                <Paperclip className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" onClick={recorder.start} title="Voice note">
                <Mic className="h-4 w-4" />
              </Button>
              <Textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }}
                placeholder="Type a message…"
                rows={1}
                className="min-h-[40px] max-h-32 resize-none flex-1"
              />
              <Button size="icon" onClick={() => void send()} disabled={sending || !text.trim()}>
                <Send className="h-4 w-4" />
              </Button>
            </div>
          )}
          {recorder.error && <p className="text-xs text-destructive mt-1">{recorder.error}</p>}
        </footer>
      )}

      {showMembers && conv.type === "group" && (
        <GroupMembersSheet conversationId={conversationId} onClose={() => setShowMembers(false)} onChanged={() => void loadAll()} />
      )}
    </div>
  );
}
