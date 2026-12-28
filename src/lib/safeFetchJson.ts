export interface SafeJsonResult<T = Record<string, unknown>> {
  ok: boolean;
  status: number;
  data: T & { error?: string };
}

/**
 * Safely fetches an API route and parses JSON without ever throwing
 * "Unexpected token '<', \"<!doctype \"... is not valid JSON".
 * Automatically retries once on transient gateway/HTML 502/503/504 responses.
 */
export async function safeFetchJson<T = Record<string, unknown>>(
  url: string,
  init?: RequestInit,
  options?: { retryOnHtmlGateway?: boolean },
): Promise<SafeJsonResult<T>> {
  const allowRetry = options?.retryOnHtmlGateway ?? true;

  for (let attempt = 0; attempt < 2; attempt++) {
    let resp: Response;
    try {
      resp = await fetch(url, {
        credentials: 'include',
        ...init,
      });
    } catch {
      if (attempt === 0 && allowRetry) {
        await new Promise((r) => setTimeout(r, 1200));
        continue;
      }
      throw new Error(
        'Could not reach the StudyTrack server. Check your internet connection and try again.',
      );
    }

    const rawText = await resp.text();
    const trimmed = rawText.trim();

    if (trimmed) {
      try {
        const parsed = JSON.parse(trimmed) as T & { error?: string };
        return { ok: resp.ok, status: resp.status, data: parsed };
      } catch {
        // Non-JSON payload (e.g., HTML proxy/gateway error or SPA fallback)
      }
    }

    const looksLikeHtml =
      trimmed.startsWith('<!doctype') ||
      trimmed.startsWith('<!DOCTYPE') ||
      trimmed.startsWith('<html');

    if (resp.status === 413) {
      throw new Error(
        'This file is larger than the 30 MB web upload limit. Compress the PDF (or upload the original .py, .txt, or .md file) and try again.',
      );
    }

    if (
      attempt === 0 &&
      allowRetry &&
      (resp.status === 502 || resp.status === 503 || resp.status === 504 || resp.status === 408)
    ) {
      await new Promise((r) => setTimeout(r, 1800));
      continue;
    }

    if (resp.status === 504 || resp.status === 408) {
      throw new Error(
        'Processing this request took too long and timed out. Try a smaller file or prompt and click again.',
      );
    }

    if (looksLikeHtml) {
      const lower = trimmed.slice(0, 1200).toLowerCase();
      if (resp.url.includes('__cookie_check') || lower.includes('<title>cookie check</title>')) {
        throw new Error(
          'Your preview session cookie expired and needs a quick page refresh. Your drafts are auto-saved — refresh the page and try again.',
        );
      }
      throw new Error(
        resp.status >= 500
          ? 'The server was temporarily restarting or busy. Please wait 3 seconds and click again.'
          : 'Your browser session refreshed and returned an HTML page instead of API data. Please refresh the page and try again.',
      );
    }

    throw new Error(
      `Server returned an unexpected response (HTTP ${resp.status}). Please try again.`,
    );
  }

  throw new Error('Request did not complete. Please try again.');
}
