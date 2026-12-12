export const MAX_PDF_BYTES = 5 * 1024 * 1024;
const MAX_REQUEST_BYTES = MAX_PDF_BYTES + 16 * 1024;

export class PdfError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

function uploadTooLarge() {
  return new PdfError(413, "pdf_too_large", "Upload a PDF that is 5 MiB or smaller.");
}

async function readBoundedBody(request: Request) {
  const contentLength = request.headers.get("content-length");
  if (contentLength !== null && Number(contentLength) > MAX_REQUEST_BYTES) {
    throw uploadTooLarge();
  }

  const reader = request.body?.getReader();
  if (!reader) {
    throw new PdfError(400, "invalid_upload", "Attach one PDF in the file field.");
  }

  let buffer = new Uint8Array(16 * 1024);
  let length = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return buffer.subarray(0, length);

      const nextLength = length + value.byteLength;
      if (nextLength > MAX_REQUEST_BYTES) throw uploadTooLarge();

      if (nextLength > buffer.byteLength) {
        const grown = new Uint8Array(
          Math.min(MAX_REQUEST_BYTES, Math.max(nextLength, buffer.byteLength * 2)),
        );
        grown.set(buffer);
        buffer = grown;
      }

      buffer.set(value, length);
      length = nextLength;
    }
  } finally {
    // A failed upload should release the reader without waiting for the sender.
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export async function readPdfUpload(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";
  if (!/^multipart\/form-data\s*(?:;|$)/i.test(contentType)) {
    throw new PdfError(415, "unsupported_media_type", "Upload the PDF as multipart form data.");
  }

  let form: FormData;
  try {
    const body = await readBoundedBody(request);
    form = await new Response(body, { headers: { "Content-Type": contentType } }).formData();
  } catch (error) {
    if (error instanceof PdfError) throw error;
    throw new PdfError(400, "invalid_upload", "The upload could not be read.");
  }

  const files = form.getAll("file");
  const file = files[0];
  if (files.length !== 1 || typeof file === "string" || !file.size) {
    throw new PdfError(400, "invalid_upload", "Attach one PDF in the file field.");
  }
  if (file.size > MAX_PDF_BYTES) throw uploadTooLarge();

  const data = new Uint8Array(await file.arrayBuffer());
  const header = new TextDecoder().decode(data.subarray(0, 9));
  if (
    (file.type && file.type !== "application/pdf" && file.type !== "application/octet-stream") ||
    !/^%PDF-(?:1\.[0-7]|2\.0)[\r\n]$/.test(header)
  ) {
    throw new PdfError(415, "invalid_pdf_format", "Upload a file in PDF format.");
  }

  return data;
}
