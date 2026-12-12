import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers";
import { refreshVacancies } from "./vacancies";

export class VacancyIngestionWorkflow extends WorkflowEntrypoint<{ DB: D1Database }> {
  async run(_event: WorkflowEvent<unknown>, step: WorkflowStep) {
    return step.do("Refresh Remote OK catalogue", {
      retries: { limit: 3, delay: "30 seconds", backoff: "exponential" },
      timeout: "2 minutes",
    }, () => refreshVacancies(this.env.DB));
  }
}
