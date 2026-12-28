export interface NormalizedCspReport {
  document: string | null;
  blocked: string | null;
  source: string | null;
  violatedDirective: string | null;
  effectiveDirective: string | null;
  disposition: string | null;
  statusCode: number | null;
  lineNumber: number | null;
  columnNumber: number | null;
}

export const MAX_CSP_REPORT_BYTES: number;
export function normalizeCspReportPayload(payload: unknown): NormalizedCspReport[];
export function isSupportedCspReportContentType(contentType: string | null): boolean;
export function shouldLogCspReport(report: NormalizedCspReport, now?: number): boolean;
export function createCspReportLogGate(options?: {
  dedupeWindowMs?: number;
  logWindowMs?: number;
  maxLogsPerWindow?: number;
  maxDedupeEntries?: number;
}): (report: NormalizedCspReport, now?: number) => boolean;

export function resolveCspReportingEndpoint(options?: {
  vercelEnv?: string;
  vercelProjectProductionUrl?: string;
  workspaceAppUrl?: string;
}): string | null;
