import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ConversationManager } from "@/components/conversation-manager";
import { requireActiveUserPage } from "@/lib/auth/dal";
import { listConversations } from "@/lib/data/conversations";
import { listTestProfiles } from "@/lib/data/profiles";

export const metadata: Metadata = { title: "Conversaciones" };

export default function ChatPage() {
  return (
    <Suspense fallback={<div className="min-h-screen p-8 text-muted">Cargando tus conversaciones…</div>}>
      <ChatContent />
    </Suspense>
  );
}

async function ChatContent() {
  await connection();
  const user = await requireActiveUserPage();
  const conversations = await listConversations(user.id);
  const testProfiles = user.role === "ADMIN" ? await listTestProfiles(user.id) : [];
  return <ConversationManager user={user} initialConversations={conversations} testProfiles={testProfiles} />;
}
