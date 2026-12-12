import { env } from "cloudflare:workers";
import { extractPdfText } from "../../../../lib/pdf";
import { PdfError, readPdfUpload } from "../../../../lib/pdf-upload";
import { extractCvProfile } from "@/lib/cv-extraction";
import { checkTurnstile, type TurnstileBindings } from "@/lib/turnstile";

const headers = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  try {
    const bindings = env as TurnstileBindings & { AI: Ai; CV_UPLOAD_LIMIT: RateLimit };
    const { AI, CV_UPLOAD_LIMIT } = bindings;
    const key = request.headers.get("CF-Connecting-IP") ?? "unknown-client";
    const { success } = await CV_UPLOAD_LIMIT.limit({ key });

    if (!success) {
      return Response.json(
        { error: { code: "rate_limited", message: "Too many uploads. Try again in a minute." } },
        { status: 429, headers: { ...headers, "Retry-After": "60" } },
      );
    }
    const rejected = await checkTurnstile(request, "cv_upload", bindings);
    if (rejected) return rejected;
    const data = await readPdfUpload(request);
    const { text, pageCount } = await extractPdfText(data);
    try {
      const profile = await extractCvProfile(AI, text);
      return Response.json({ profile, pageCount }, { headers });
    } catch (error) {
      console.warn("CV profile generation failed", { errorType: error instanceof Error ? error.name : "unknown" });
      return Response.json({
        error: { code: "profile_extraction_failed", message: "We could read the PDF but couldn’t build a profile. Try again or enter it manually." },
      }, { status: 502, headers });
    }
  } catch (error) {
    if (error instanceof PdfError) {
      return Response.json(
        { error: { code: error.code, message: error.message } },
        { status: error.status, headers },
      );
    }

    return Response.json(
      { error: { code: "extraction_failed", message: "Extraction failed. Try again or enter your profile manually." } },
      { status: 500, headers },
    );
  }
}
