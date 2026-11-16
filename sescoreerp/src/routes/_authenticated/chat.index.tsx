import { createFileRoute } from "@tanstack/react-router";
import { MessageSquare } from "lucide-react";

export const Route = createFileRoute("/_authenticated/chat/")({ component: ChatIndex });

function ChatIndex() {
  return (
    <div className="grid h-full place-items-center text-center p-8">
      <div className="space-y-2 max-w-sm">
        <MessageSquare className="h-10 w-10 mx-auto text-muted-foreground" />
        <h2 className="text-lg font-semibold">Office Chat</h2>
        <p className="text-sm text-muted-foreground">
          Select a chat from the left, or start a new conversation. Messages are stored encrypted at rest and only visible to participants (and Super Admin for audit).
        </p>
      </div>
    </div>
  );
}
