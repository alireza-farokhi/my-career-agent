import { getDocument } from "unpdf/pdfjs";
import { PdfError } from "./pdf-upload";

const MAX_PAGES = 20;
const MAX_TEXT_LENGTH = 50_000;

export async function extractPdfText(data: Uint8Array) {
  const task = getDocument({
    data,
    stopAtErrors: true,
    useSystemFonts: false,
    useWorkerFetch: false,
    useWasm: false,
    verbosity: -1,
  });

  try {
    const pdf = await task.promise;
    if (pdf.numPages > MAX_PAGES) {
      throw new PdfError(413, "too_many_pages", "Upload a PDF with 20 pages or fewer.");
    }

    let text = "";
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      const reader = page.streamTextContent().getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          for (const item of value.items) {
            if (!("str" in item)) continue;
            const separator = item.hasEOL ? "\n" : " ";
            if (text.length + item.str.length + separator.length > MAX_TEXT_LENGTH) {
              throw new PdfError(413, "too_much_text", "The PDF contains too much text. Try a shorter PDF.");
            }
            text += item.str + separator;
          }
        }
      } finally {
        await reader.cancel().catch(() => {});
        reader.releaseLock();
        page.cleanup();
      }
      text = text.trimEnd() + "\n\n";
    }

    text = text.trim();
    if (!text) {
      throw new PdfError(422, "no_extractable_text", "Use a text-based PDF or enter your profile manually.");
    }
    return { text, pageCount: pdf.numPages };
  } catch (error) {
    if (error instanceof PdfError) throw error;
    if (error instanceof Error && error.name === "PasswordException") {
      throw new PdfError(422, "password_protected_pdf", "Upload a PDF without password protection.");
    }
    throw new PdfError(422, "unreadable_pdf", "The PDF could not be read. Try another PDF or enter your profile manually.");
  } finally {
    await task.destroy();
  }
}
