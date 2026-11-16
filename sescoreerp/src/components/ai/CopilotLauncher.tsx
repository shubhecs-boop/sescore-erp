import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Sparkles, Send, X, Plus, Trash2, ThumbsUp, ThumbsDown, Loader2, MessagesSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import {
  listConversations,
  getConversation,
  sendCopilotMessage,
  deleteConversation,
  recordCopilotFeedback,
  listCopilotPrompts,
} from "@/lib/ai-copilot.functions";

type Msg = { id: string; role: string; content: string; model?: string | null; tool?: string | null; created_at: string };

export function CopilotLauncher() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  if (!user) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-40 grid h-12 w-12 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg ring-2 ring-primary/30 hover:scale-105 transition-transform"
        aria-label="Open AI Copilot"
        title="AI Copilot"
      >
        <Sparkles className="h-5 w-5" />
      </button>
      <CopilotPanel open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function CopilotPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  const list = useServerFn(listConversations);
  const get = useServerFn(getConversation);
  const send = useServerFn(sendCopilotMessage);
  const del = useServerFn(deleteConversation);
  const prompts = useServerFn(listCopilotPrompts);
  const feedback = useServerFn(recordCopilotFeedback);

  const conversationsQ = useQuery({
    queryKey: ["copilot.convs"],
    queryFn: () => list({}),
    enabled: open,
  });
  const convQ = useQuery({
    queryKey: ["copilot.conv", activeId],
    queryFn: () => get({ data: { id: activeId! } }),
    enabled: open && !!activeId,
  });
  const promptsQ = useQuery({
    queryKey: ["copilot.prompts"],
    queryFn: () => prompts({}),
    enabled: open,
  });

  const sendM = useMutation({
    mutationFn: (vars: { message: string; tool?: string }) =>
      send({ data: { conversation_id: activeId, message: vars.message, tool: vars.tool } }),
    onSuccess: (res) => {
      setActiveId(res.conversation_id);
      qc.invalidateQueries({ queryKey: ["copilot.conv", res.conversation_id] });
      qc.invalidateQueries({ queryKey: ["copilot.convs"] });
    },
    onError: (e: Error) => toast.error(e.message || "Copilot failed"),
  });

  const delM = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: () => {
      setActiveId(null);
      qc.invalidateQueries({ queryKey: ["copilot.convs"] });
    },
  });

  const fbM = useMutation({
    mutationFn: (vars: { message_id: string; rating: -1 | 1 }) =>
      feedback({ data: { message_id: vars.message_id, rating: vars.rating } }),
    onSuccess: () => toast.success("Thanks for the feedback"),
  });

  const messages: Msg[] = (convQ.data?.messages ?? []) as Msg[];
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages.length, sendM.isPending]);

  const [input, setInput] = useState("");
  const [tool, setTool] = useState<string | undefined>();

  function submit() {
    const text = input.trim();
    if (!text || sendM.isPending) return;
    sendM.mutate({ message: text, tool });
    setInput("");
    setTool(undefined);
  }

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent side="right" className="w-full sm:max-w-lg p-0 flex flex-col gap-0">
        <SheetHeader className="px-4 py-3 border-b flex flex-row items-center justify-between space-y-0">
          <SheetTitle className="flex items-center gap-2 text-base">
            <Sparkles className="h-4 w-4 text-primary" />
            SES Copilot
          </SheetTitle>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" onClick={() => setShowHistory((v) => !v)} title="History">
              <MessagesSquare className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" onClick={() => setActiveId(null)} title="New chat">
              <Plus className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" onClick={onClose}><X className="h-4 w-4" /></Button>
          </div>
        </SheetHeader>

        {showHistory ? (
          <div className="flex-1 overflow-hidden">
            <ScrollArea className="h-full">
              <div className="p-3 space-y-1">
                {(conversationsQ.data?.rows ?? []).map((c: any) => (
                  <div key={c.id} className={cn(
                    "group flex items-center justify-between rounded-md px-2 py-1.5 text-sm hover:bg-accent cursor-pointer",
                    activeId === c.id && "bg-accent",
                  )} onClick={() => { setActiveId(c.id); setShowHistory(false); }}>
                    <span className="truncate">{c.title}</span>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); delM.mutate(c.id); }}
                      className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive"
                      aria-label="Delete conversation"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
                {(!conversationsQ.data?.rows || conversationsQ.data.rows.length === 0) && (
                  <p className="text-xs text-muted-foreground p-3">No conversations yet.</p>
                )}
              </div>
            </ScrollArea>
          </div>
        ) : (
          <>
            <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
              {messages.length === 0 && !sendM.isPending && (
                <div className="text-sm text-muted-foreground space-y-3">
                  <p>Ask anything about SES ERP. The Copilot can summarize, draft, and explain — but it won't take destructive actions.</p>
                  <div className="flex flex-wrap gap-2">
                    {(promptsQ.data?.rows ?? []).filter((p: any) => p.key !== "copilot.global.system").map((p: any) => (
                      <button
                        key={p.key}
                        onClick={() => { setTool(p.key); setInput(p.title); }}
                        className="text-xs rounded-full border px-3 py-1 hover:bg-accent"
                      >
                        {p.title}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((m) => (
                <div key={m.id} className={cn("flex flex-col gap-1", m.role === "user" ? "items-end" : "items-start")}>
                  <div className={cn(
                    "max-w-[88%] rounded-lg px-3 py-2 text-sm whitespace-pre-wrap break-words",
                    m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted",
                  )}>
                    {m.content}
                  </div>
                  {m.role === "assistant" && (
                    <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                      {m.model && <Badge variant="outline" className="text-[10px] px-1 py-0">{m.model.split("/").pop()}</Badge>}
                      <button onClick={() => fbM.mutate({ message_id: m.id, rating: 1 })} className="p-1 hover:text-foreground"><ThumbsUp className="h-3 w-3" /></button>
                      <button onClick={() => fbM.mutate({ message_id: m.id, rating: -1 })} className="p-1 hover:text-foreground"><ThumbsDown className="h-3 w-3" /></button>
                    </div>
                  )}
                </div>
              ))}

              {sendM.isPending && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Thinking…
                </div>
              )}
            </div>

            <div className="border-t p-3 space-y-2">
              {tool && (
                <div className="flex items-center gap-2 text-xs">
                  <Badge variant="secondary">{tool.split(".").pop()}</Badge>
                  <button onClick={() => setTool(undefined)} className="text-muted-foreground hover:text-foreground">clear</button>
                </div>
              )}
              <div className="flex items-end gap-2">
                <Textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask the Copilot…"
                  rows={2}
                  className="resize-none"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      submit();
                    }
                  }}
                />
                <Button onClick={submit} disabled={sendM.isPending || !input.trim()} size="icon">
                  <Send className="h-4 w-4" />
                </Button>
              </div>
              <p className="text-[10px] text-muted-foreground">
                Powered by Lovable AI · 30 messages / 5 min · Logged for audit
              </p>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
