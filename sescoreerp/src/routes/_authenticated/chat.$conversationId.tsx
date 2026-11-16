import { createFileRoute } from "@tanstack/react-router";
import { ChatThread } from "@/components/chat/ChatThread";

export const Route = createFileRoute("/_authenticated/chat/$conversationId")({ component: ChatThreadPage });

function ChatThreadPage() {
  const { conversationId } = Route.useParams();
  return <ChatThread conversationId={conversationId} />;
}
