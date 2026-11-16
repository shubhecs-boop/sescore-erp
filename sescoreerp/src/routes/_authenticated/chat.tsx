import { createFileRoute, Outlet } from "@tanstack/react-router";
import { ConversationList } from "@/components/chat/ConversationList";

export const Route = createFileRoute("/_authenticated/chat")({ component: ChatLayout });

function ChatLayout() {
  return (
    <div className="grid h-[calc(100vh-3.5rem)] grid-cols-[320px_1fr] overflow-hidden">
      <ConversationList />
      <div className="bg-muted/20"><Outlet /></div>
    </div>
  );
}
