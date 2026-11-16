import { useState, useRef, useEffect } from "react";
import { useServerFn } from "@tanstack/react-start";
import ReactMarkdown from "react-markdown";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Sparkles, Send, Loader2, User, Bot } from "lucide-react";
import { toast } from "sonner";
import { aiTenderAssistant } from "@/lib/tenders.functions";

type Msg = { role: "user" | "assistant"; content: string };

const QUICK_PROMPTS = [
  { label: "Should we bid?", prompt: "Give me a clear bid / no-bid recommendation with the top 3 reasons." },
  { label: "Draft pre-bid queries", prompt: "Draft 5 sharp pre-bid clarification queries we should raise." },
  { label: "Eligibility gaps", prompt: "Summarize where our eligibility is weak vs the criteria, and how to plug each gap." },
  { label: "Risk register", prompt: "List the top 5 commercial and execution risks for this tender, with mitigation." },
  { label: "Competitive edge", prompt: "What is our strongest competitive angle for this tender? Suggest the pitch." },
];

export function AssistantTab({ tenderId }: { tenderId: string }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const ask = useServerFn(aiTenderAssistant);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs, busy]);

  async function send(text: string) {
    if (!text.trim() || busy) return;
    const next = [...msgs, { role: "user" as const, content: text }];
    setMsgs(next);
    setInput("");
    setBusy(true);
    try {
      const { reply } = await ask({ data: { tender_id: tenderId, history: msgs.slice(-20), user_msg: text } });
      setMsgs([...next, { role: "assistant", content: reply }]);
    } catch (e: any) {
      toast.error(e.message || "AI failed");
      setMsgs(next); // keep user msg
    } finally { setBusy(false); }
  }

  return (
    <Card className="p-4 flex flex-col h-[70vh]">
      <div className="flex items-center gap-2 mb-3">
        <Sparkles className="h-4 w-4 text-primary" />
        <h3 className="font-medium">AI Tender Assistant</h3>
        <Badge variant="outline" className="ml-auto text-xs">Gemini 2.5 Pro</Badge>
      </div>
      <div className="flex flex-wrap gap-1.5 mb-3">
        {QUICK_PROMPTS.map((q) => (
          <Button key={q.label} size="sm" variant="outline" className="h-7 text-xs" disabled={busy} onClick={() => send(q.prompt)}>
            {q.label}
          </Button>
        ))}
      </div>
      <div className="flex-1 overflow-y-auto space-y-3 pr-1">
        {msgs.length === 0 && !busy && (
          <p className="text-sm text-muted-foreground text-center py-8">
            Ask anything about this tender. Try a quick prompt above ↑
          </p>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`flex gap-2 ${m.role === "user" ? "justify-end" : ""}`}>
            {m.role === "assistant" && <Bot className="h-5 w-5 text-primary shrink-0 mt-1" />}
            <div className={`rounded-lg px-3 py-2 text-sm max-w-[85%] ${m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
              {m.role === "assistant"
                ? <div className="prose prose-sm dark:prose-invert max-w-none [&>*:first-child]:mt-0 [&>*:last-child]:mb-0"><ReactMarkdown>{m.content}</ReactMarkdown></div>
                : <p className="whitespace-pre-wrap">{m.content}</p>}
            </div>
            {m.role === "user" && <User className="h-5 w-5 shrink-0 mt-1" />}
          </div>
        ))}
        {busy && (
          <div className="flex gap-2">
            <Bot className="h-5 w-5 text-primary shrink-0 mt-1" />
            <div className="rounded-lg px-3 py-2 bg-muted text-sm flex items-center gap-2">
              <Loader2 className="h-3 w-3 animate-spin" /> Thinking…
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>
      <div className="mt-3 flex gap-2 items-end">
        <Textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about this tender…"
          rows={2}
          className="resize-none"
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }}
        />
        <Button onClick={() => send(input)} disabled={busy || !input.trim()}>
          <Send className="h-4 w-4" />
        </Button>
      </div>
    </Card>
  );
}
