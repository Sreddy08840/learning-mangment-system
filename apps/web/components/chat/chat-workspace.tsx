"use client";

import React, { useEffect, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";
import { MessageSquare, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { useAuth } from "@/hooks/use-auth";
import { apiFetch, getStoredTokens } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";

const SOCKET_URL =
  process.env.NEXT_PUBLIC_SOCKET_URL ||
  (typeof window === "undefined" ? "http://localhost:4000" : window.location.origin);

interface ChatConversation {
  id: string;
  student: { id: string; fullName: string; email: string };
  mentor: { id: string; fullName: string; email: string };
  course?: { id: string; title: string } | null;
  messages: { id: string; content: string; createdAt: string }[];
  _count: { messages: number };
}

interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  content: string;
  isRead: boolean;
  createdAt: string;
  sender: { id: string; fullName: string; role: string };
}

export function ChatWorkspace() {
  const { user } = useAuth();
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  async function loadConversations() {
    try {
      const res = await apiFetch<ChatConversation[]>("/conversations");
      const list = res.data || [];
      setConversations(list);
      if (!activeId && list.length > 0) {
        setActiveId(list[0].id);
      }
    } catch {
      toast.error("Failed to load conversations");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadConversations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const { accessToken } = getStoredTokens();
    if (!accessToken) return;

    const socket = io(SOCKET_URL, {
      auth: { token: accessToken },
      withCredentials: true,
    });
    socketRef.current = socket;

    socket.on("message:new", (msg: ChatMessage) => {
      setMessages((prev) => {
        if (msg.conversationId !== activeId) return prev;
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
      loadConversations();
    });

    socket.on("message:read", (payload: { conversationId: string }) => {
      if (payload.conversationId === activeId) {
        setMessages((prev) => prev.map((m) => ({ ...m, isRead: true })));
      }
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId]);

  useEffect(() => {
    if (!activeId) return;
    socketRef.current?.emit("conversation:join", activeId);

    apiFetch<ChatMessage[]>(`/conversations/${activeId}/messages`)
      .then((res) => {
        setMessages(res.data || []);
        apiFetch(`/conversations/${activeId}/read`, { method: "PATCH" }).catch(() => {});
      })
      .catch(() => toast.error("Failed to load messages"));

    return () => {
      socketRef.current?.emit("conversation:leave", activeId);
    };
  }, [activeId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!activeId || !draft.trim()) return;
    setSending(true);
    try {
      const res = await apiFetch<ChatMessage>("/messages", {
        method: "POST",
        body: JSON.stringify({ conversationId: activeId, content: draft.trim() }),
      });
      setDraft("");
      if (res.data) {
        setMessages((prev) =>
          prev.some((m) => m.id === res.data!.id) ? prev : [...prev, res.data!],
        );
      }
      loadConversations();
    } catch (err: any) {
      toast.error(err.message || "Could not send message");
    } finally {
      setSending(false);
    }
  }

  if (loading) return <Skeleton className="h-[520px]" />;

  if (conversations.length === 0) {
    return (
      <EmptyState
        icon={MessageSquare}
        title="No active conversations yet"
        description="Conversations become available once a student enrolls in a course and starts a thread with their mentor."
      />
    );
  }

  const activeConvo = conversations.find((c) => c.id === activeId);

  return (
    <Card className="grid h-[600px] overflow-hidden md:grid-cols-12">
      {/* Conversation list */}
      <div className="border-b border-border md:col-span-4 md:border-b-0 md:border-r">
        <div className="border-b border-border p-4 font-bold text-foreground">Conversations</div>
        <div className="max-h-[530px] divide-y divide-border overflow-y-auto">
          {conversations.map((c) => {
            const partner = user?.role === "MENTOR" ? c.student : c.mentor;
            const selected = c.id === activeId;
            return (
              <button
                key={c.id}
                onClick={() => setActiveId(c.id)}
                className={`w-full p-4 text-left transition-colors ${
                  selected ? "bg-blue-50 dark:bg-blue-950/40" : "hover:bg-muted/50"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-bold text-foreground">
                    {partner.fullName}
                  </span>
                  {c._count.messages > 0 ? (
                    <Badge variant="default">{c._count.messages}</Badge>
                  ) : null}
                </div>
                {c.course ? (
                  <p className="truncate text-[11px] font-medium text-brand-blue">
                    {c.course.title}
                  </p>
                ) : null}
                {c.messages[0] ? (
                  <p className="mt-1 truncate text-xs text-muted-foreground">
                    {c.messages[0].content}
                  </p>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* Message thread */}
      <div className="flex flex-col md:col-span-8">
        <div className="border-b border-border p-4">
          <p className="font-bold text-foreground">
            {activeConvo
              ? user?.role === "MENTOR"
                ? activeConvo.student.fullName
                : activeConvo.mentor.fullName
              : "Select a conversation"}
          </p>
          {activeConvo?.course ? (
            <p className="text-xs text-muted-foreground">{activeConvo.course.title}</p>
          ) : null}
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {messages.map((msg) => {
            const mine = msg.senderId === user?.id;
            return (
              <div key={msg.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[75%] rounded-2xl px-4 py-2.5 text-sm ${
                    mine
                      ? "bg-brand-blue text-white"
                      : "border border-border bg-muted text-foreground"
                  }`}
                >
                  <p>{msg.content}</p>
                  <div
                    className={`mt-1 flex items-center justify-end gap-2 text-[10px] ${
                      mine ? "text-blue-100" : "text-muted-foreground"
                    }`}
                  >
                    <span>{formatDateTime(msg.createdAt)}</span>
                    {mine ? <span>{msg.isRead ? "Read" : "Sent"}</span> : null}
                  </div>
                </div>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>

        <form onSubmit={handleSend} className="flex gap-2 border-t border-border p-3">
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Write a message..."
            disabled={!activeId || sending}
          />
          <Button type="submit" disabled={!activeId || sending || !draft.trim()}>
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </div>
    </Card>
  );
}
