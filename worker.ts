import app from "vinext/server/fetch-handler";
import { routeVacancyChatRequest, type VacancyChatBindings } from "./lib/agents/routing";
import { getSession } from "./lib/auth";
import { getChatVacancy } from "./lib/agents/vacancy-context";

export { VacancyChatAgent } from "./lib/agents/vacancy-chat-agent";
export { VacancyIngestionWorkflow } from "./lib/vacancy-ingestion-workflow";

type WorkerBindings = VacancyChatBindings & { DB: D1Database; VACANCY_INGESTION: Workflow };

export default {
  async scheduled(controller: ScheduledController, env: WorkerBindings) {
    await env.VACANCY_INGESTION.create({ id: `catalogue-${controller.scheduledTime}` });
  },
  async fetch(request: Request, env: WorkerBindings, ctx: ExecutionContext) {
    const chat = await routeVacancyChatRequest(request, env, async (chatRequest, vacancyId) => {
      const session = await getSession(chatRequest.headers);
      if (!session) return 401;
      if (!await getChatVacancy(env.DB, vacancyId)) return 404;
      return { userId: session.user.id };
    });
    if (chat) return chat;

    return app.fetch(request, env, ctx);
  },
} satisfies ExportedHandler<WorkerBindings>;
