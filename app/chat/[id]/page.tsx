import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArchivedConversation } from "@/components/archived-conversation";
import { ChatRoom } from "@/components/chat-room";
import { chatRoomKey } from "@/lib/chat/state";
import { requireActiveUserPage } from "@/lib/auth/dal";
import { getOwnedConversation, listConversations, listMessages } from "@/lib/data/conversations";
import { uuidSchema } from "@/lib/validation/schemas";

export const metadata: Metadata = { title: "Conversación" };

export default function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="min-h-screen p-8 text-muted">Cargando la conversación…</div>}>
      <ConversationContent params={params} />
    </Suspense>
  );
}

async function ConversationContent({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  const user = await requireActiveUserPage();
  const conversation = await getOwnedConversation(user.id, id);
  if (!conversation) notFound();
  const conversations = await listConversations(user.id);

  if (conversation.status === "archived") {
    return (
      <ArchivedConversation
        user={user}
        conversation={conversation}
        conversations={conversations}
      />
    );
  }

  const messages = await listMessages(id);
  return (
    <ChatRoom
      key={chatRoomKey(user.id, conversation.id)}
      user={user}
      conversation={conversation}
      conversations={conversations}
      initialMessages={messages}
    />
  );
}
