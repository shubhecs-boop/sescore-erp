import { createFileRoute, Navigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { ChatThread } from "@/components/chat/ChatThread";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ShieldAlert } from "lucide-react";

export const Route = createFileRoute("/_authenticated/chat/admin")({ component: ChatAdmin });

interface Row { id: string; type: "direct" | "group"; name: string | null; last_message_at: string; created_by: string; }

function ChatAdmin() {
  const { hasRole, loading } = useAuth();
  const [rows, setRows] = useState<Row[]>([]);
  const [creators, setCreators] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    if (!hasRole("super_admin")) return;
    void supabase.from("chat_conversations").select("id, type, name, last_message_at, created_by").order("last_message_at", { ascending: false }).limit(200)
      .then(async ({ data }) => {
        const list = (data ?? []) as Row[];
        setRows(list);
        const ids = Array.from(new Set(list.map((r) => r.created_by)));
        if (ids.length) {
          const { data: profs } = await supabase.from("profiles").select("id, full_name").in("id", ids);
          const map: Record<string, string> = {};
          (profs ?? []).forEach((p: any) => { map[p.id] = p.full_name ?? p.id.slice(0, 8); });
          setCreators(map);
        }
      });
  }, [hasRole]);

  if (loading) return null;
  if (!hasRole("super_admin")) return <Navigate to="/chat" />;

  const filtered = rows.filter((r) => !search || (r.name ?? "").toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="grid h-full grid-cols-[360px_1fr]">
      <aside className="border-r bg-card flex flex-col">
        <div className="border-b p-3 flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-amber-500" />
          <h2 className="text-sm font-semibold flex-1">Audit · all conversations</h2>
          <Link to="/chat" className="text-xs text-muted-foreground hover:underline">Back</Link>
        </div>
        <div className="p-2 border-b">
          <Input placeholder="Search by name" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <ul className="flex-1 overflow-y-auto divide-y">
          {filtered.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => setActive(r.id)}
                className={`w-full text-left px-3 py-2 hover:bg-muted/50 ${active === r.id ? "bg-muted" : ""}`}
              >
                <p className="text-sm font-medium truncate">{r.name ?? (r.type === "direct" ? "Direct chat" : "(unnamed)")}</p>
                <p className="text-xs text-muted-foreground truncate">
                  {r.type} · created by {creators[r.created_by] ?? r.created_by.slice(0, 8)} · {new Date(r.last_message_at).toLocaleString()}
                </p>
              </button>
            </li>
          ))}
        </ul>
      </aside>
      <section>
        {active ? (
          <ChatThread conversationId={active} readOnly />
        ) : (
          <div className="grid h-full place-items-center">
            <Card className="p-6 max-w-md text-center">
              <p className="text-sm text-muted-foreground">Pick a conversation to audit. You can read all messages and media; you cannot post here.</p>
            </Card>
          </div>
        )}
      </section>
    </div>
  );
}
