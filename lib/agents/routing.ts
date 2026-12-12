import { getAgentByName, routeAgentRequest } from "agents";
import { isVacancyId, VACANCY_CHAT_AGENT } from "./chat-scope";
import type { VacancyChatAgent } from "./vacancy-chat-agent";

export type VacancyChatBindings = {
  VacancyChatAgent: DurableObjectNamespace<VacancyChatAgent>;
};

export type AuthorizeVacancyChat = (
  request: Request,
  vacancyId: string,
) => Promise<{ userId: string } | 401 | 403 | 404>;

const chatPath = `/agents/${VACANCY_CHAT_AGENT}`;

function chatError(status: number, message: string) {
  return new Response(message, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

/** Handle the public vacancy alias before passing unrelated requests to the app. */
export async function routeVacancyChatRequest(
  request: Request,
  env: VacancyChatBindings,
  authorize: AuthorizeVacancyChat,
): Promise<Response | null> {
  const url = new URL(request.url);
  if (url.pathname !== chatPath && !url.pathname.startsWith(`${chatPath}/`)) {
    return null;
  }

  const [vacancyId, endpoint, ...rest] = url.pathname.slice(chatPath.length + 1).split("/");
  const isSocket = request.headers.get("Upgrade")?.toLowerCase() === "websocket";
  if (
    !isVacancyId(vacancyId) ||
    rest.length ||
    (isSocket ? endpoint !== undefined : endpoint !== "get-messages")
  ) {
    return chatError(404, "Conversation not found.");
  }
  if (request.method !== "GET") return chatError(405, "Method not allowed.");

  const origin = request.headers.get("Origin");
  if ((isSocket || origin !== null) && origin !== url.origin) {
    return chatError(403, "Cross-origin chat requests are forbidden.");
  }

  const access = await authorize(request, vacancyId);
  if (access === 401) return chatError(401, "Sign in to open this conversation.");
  if (access === 403) return chatError(403, "You cannot open this conversation.");
  if (access === 404) return chatError(404, "Conversation not found.");

  // The browser supplies a vacancy ID. The server selects the account's room.
  const key = new TextEncoder().encode(JSON.stringify([access.userId, vacancyId]));
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", key));
  const room = Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
  if (isSocket) {
    const agent = await getAgentByName(env.VacancyChatAgent, room);
    await agent.bindVacancy({ userId: access.userId, vacancyId });
  }
  url.pathname = `${chatPath}/${room}${isSocket ? "" : "/get-messages"}`;

  const forwarded = new Request(url, request);
  forwarded.headers.delete("Cookie");
  forwarded.headers.delete("Authorization");
  const response = await routeAgentRequest(forwarded, env);
  if (!response) return chatError(404, "Conversation not found.");
  if (isSocket) return response;

  const privateResponse = new Response(response.body, response);
  privateResponse.headers.set("Cache-Control", "private, no-store");
  return privateResponse;
}
