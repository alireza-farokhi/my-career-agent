"use client";

import { useAgentChat } from "@cloudflare/ai-chat/react";
import { useAgent } from "agents/react";
import { useState, useSyncExternalStore, type FormEvent } from "react";
import { MAX_CHAT_MESSAGE_LENGTH, VACANCY_CHAT_AGENT } from "@/lib/agents/chat-scope";

const conversationStarters = ["How well do I fit this role?", "Help me prepare my application", "What skills should I build?"];

const subscribeToHydration = () => () => {};
const getClientHydrationSnapshot = () => true;
const getServerHydrationSnapshot = () => false;

export function VacancyChat({ vacancyId }: { vacancyId: string }) {
  const hydrated = useSyncExternalStore(subscribeToHydration, getClientHydrationSnapshot, getServerHydrationSnapshot);

  if (!hydrated) {
    return <p className="mt-6" role="status">Opening conversation…</p>;
  }

  return <ConnectedVacancyChat vacancyId={vacancyId} />;
}

function ConnectedVacancyChat({ vacancyId }: { vacancyId: string }) {
  const [draft, setDraft] = useState("");
  const [connection, setConnection] = useState<"connecting" | "connected" | "reconnecting">("connecting");
  const [sending, setSending] = useState(false);
  const [sendFailed, setSendFailed] = useState(false);
  const agent = useAgent({
    agent: VACANCY_CHAT_AGENT,
    name: vacancyId,
    onOpen: () => setConnection("connected"),
    onClose: () => setConnection("reconnecting"),
  });
  const { messages, sendMessage, status, error, stop } = useAgentChat({
    agent,
    resume: true,
    syncMessagesToServer: false,
  });
  const connected = connection === "connected";
  const generating = status === "streaming" || status === "submitted";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !connected || generating || sending) return;
    setDraft("");
    setSendFailed(false);
    setSending(true);
    try {
      await sendMessage({ text });
    } catch {
      setSendFailed(true);
    } finally {
      setSending(false);
    }
  }

  return (
    <section aria-label="Conversation" className="mt-6 space-y-5">
      {!connected && (
        <p role="status">{connection === "connecting" ? "Connecting…" : "Reconnecting…"}</p>
      )}
      {agent.connectionError && (
        <p role="alert">Could not connect to this conversation. Reload the page to try again.</p>
      )}
      {messages.length === 0 && connected && (
        <div className="chat-starters">
          <p>Ask about this role.</p>
          <ul>
            {conversationStarters.map((question) => (
              <li key={question}><button type="button" className="result-edit" onClick={() => setDraft(question)}>{question}</button></li>
            ))}
          </ul>
        </div>
      )}
      {messages.length > 0 && (
        <ol className="space-y-4">
          {messages.map((message) => (
            <li key={message.id} className="rounded-xl border border-zinc-400/40 px-4 py-3">
              <p className="mb-1 text-sm font-semibold">{message.role === "user" ? "You" : "Career assistant"}</p>
              <div className="whitespace-pre-wrap break-words">
                {message.parts.map((part, index) => part.type === "text" ? (
                  <p key={index}>{part.text}</p>
                ) : null)}
              </div>
            </li>
          ))}
        </ol>
      )}
      {generating && <p role="status">Generating reply…</p>}
      {(error || sendFailed) && <p role="alert">The chat request failed. Please try again.</p>}
      <form onSubmit={submit} className="space-y-3">
        <label htmlFor="chat-message" className="block text-sm font-semibold">Message</label>
        <textarea
          id="chat-message"
          className="w-full rounded-lg border border-zinc-400 bg-transparent px-3 py-2"
          rows={3}
          maxLength={MAX_CHAT_MESSAGE_LENGTH}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <div className="flex items-center gap-4">
          <button
            type="submit"
            disabled={!connected || generating || sending || !draft.trim()}
            className="job-button"
          >
            Send
          </button>
          {connected && generating && (
            <button type="button" onClick={() => void stop()} className="underline underline-offset-4">
              Stop reply
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
