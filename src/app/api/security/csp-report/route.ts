import {
  isSupportedCspReportContentType,
  MAX_CSP_REPORT_BYTES,
  normalizeCspReportPayload,
  shouldLogCspReport,
} from "@/lib/security/csp-report.mjs";

const responseHeaders = {
  "Cache-Control": "no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
};

function emptyResponse(status: number) {
  return new Response(null, { status, headers: responseHeaders });
}

class ReportBodyTooLargeError extends Error {}

async function readBoundedBody(request: Request): Promise<string> {
  const reader = request.body?.getReader();
  if (!reader) return "";

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > MAX_CSP_REPORT_BYTES) {
      try { await reader.cancel(); } catch { /* request is already rejected */ }
      throw new ReportBodyTooLargeError("CSP report payload exceeds the configured limit");
    }
    chunks.push(value);
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder("utf-8", { fatal: true }).decode(combined);
}

export async function POST(request: Request) {
  if (!isSupportedCspReportContentType(request.headers.get("content-type"))) {
    return emptyResponse(415);
  }

  const declaredLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_CSP_REPORT_BYTES) {
    return emptyResponse(413);
  }

  let rawBody: string;
  try {
    rawBody = await readBoundedBody(request);
  } catch (error) {
    if (error instanceof ReportBodyTooLargeError) return emptyResponse(413);
    return emptyResponse(400);
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return emptyResponse(400);
  }

  const reports = normalizeCspReportPayload(payload);
  for (const report of reports) {
    if (shouldLogCspReport(report)) {
      // Only normalized allow-listed fields reach logs; no raw request body is retained.
      console.warn("[security:csp-report]", report);
    }
  }

  return emptyResponse(204);
}
