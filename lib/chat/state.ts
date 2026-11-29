export function chatRoomKey(userId: string, conversationId: string): string {
  return `${userId}:${conversationId}`;
}
