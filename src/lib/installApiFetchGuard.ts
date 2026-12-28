const BINARY_API_PATH_RE =
  /^\/api\/(extension\/download\.zip|video-sessions\/[^/]+\/(frame|clip|stream))/i;

let guardInstalled = false;
let bannerShown = false;

function isSameOriginApiUrl(input: RequestInfo | URL): { isApi: boolean; pathname: string } {
  try {
    const raw =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.href
          : input.url;
    const resolved = new URL(raw, window.location.origin);
    if (resolved.origin !== window.location.origin) {
      return { isApi: false, pathname: resolved.pathname };
    }
    return { isApi: resolved.pathname.startsWith('/api/'), pathname: resolved.pathname };
  } catch {
    return { isApi: false, pathname: '' };
  }
}

function looksLikeHtmlBody(text: string): boolean {
  const t = text.trimStart().slice(0, 240).toLowerCase();
  return t.startsWith('<!doctype') || t.startsWith('<html') || t.startsWith('<head') || t.startsWith('<body');
}

function showSessionRefreshBanner() {
  if (typeof document === 'undefined' || bannerShown) return;
  bannerShown = true;

  const bar = document.createElement('div');
  bar.id = 'studytrack-session-refresh-banner';
  bar.setAttribute('role', 'alert');
  bar.style.cssText = [
    'position:fixed',
    'bottom:20px',
    'left:50%',
    'transform:translateX(-50%)',
    'z-index:2147483647',
    'display:flex',
    'align-items:center',
    'gap:12px',
    'max-width:min(92vw,560px)',
    'padding:12px 16px',
    'border-radius:14px',
    'background:rgba(15,23,42,0.96)',
    'border:1px solid rgba(56,189,248,0.45)',
    'box-shadow:0 16px 40px rgba(0,0,0,0.45)',
    'color:#f1f5f9',
    'font-family:system-ui,-apple-system,sans-serif',
    'font-size:13px',
    'line-height:1.4',
    'backdrop-filter:blur(12px)',
  ].join(';');

  const msg = document.createElement('span');
  msg.textContent =
    'Your preview session refreshed. Your drafts are auto-saved — reload to reconnect AI tools.';

  const reloadBtn = document.createElement('button');
  reloadBtn.type = 'button';
  reloadBtn.textContent = 'Refresh Page';
  reloadBtn.style.cssText = [
    'flex-shrink:0',
    'padding:6px 12px',
    'border-radius:8px',
    'border:none',
    'background:#0284c7',
    'color:#ffffff',
    'font-weight:600',
    'font-size:12px',
    'cursor:pointer',
  ].join(';');
  reloadBtn.onclick = () => window.location.reload();

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.textContent = '×';
  closeBtn.setAttribute('aria-label', 'Dismiss');
  closeBtn.style.cssText = [
    'flex-shrink:0',
    'padding:2px 6px',
    'border:none',
    'background:transparent',
    'color:#94a3b8',
    'font-size:18px',
    'line-height:1',
    'cursor:pointer',
  ].join(';');
  closeBtn.onclick = () => {
    bar.remove();
    bannerShown = false;
  };

  bar.appendChild(msg);
  bar.appendChild(reloadBtn);
  bar.appendChild(closeBtn);
  document.body.appendChild(bar);
}

function makeSyntheticJsonErrorResponse(
  status: number,
  error: string,
  code: string,
): Response {
  return new Response(JSON.stringify({ error, code }), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-StudyTrack-Guard': code,
    },
  });
}

function classifyHtmlApiResponse(resp: Response, bodyText: string): {
  status: number;
  error: string;
  code: string;
  isSessionCookieCheck: boolean;
} {
  const lower = bodyText.slice(0, 1500).toLowerCase();
  const isCookieCheck =
    resp.url.includes('__cookie_check') ||
    resp.url.includes('accounts.google.com') ||
    lower.includes('<title>cookie check</title>') ||
    lower.includes('aistudio_auth_flow');

  if (isCookieCheck) {
    return {
      status: 401,
      error:
        'Your preview session cookie expired and needs a quick page refresh. Your work is auto-saved — refresh the page and try again.',
      code: 'SESSION_REFRESH_REQUIRED',
      isSessionCookieCheck: true,
    };
  }

  if (resp.status === 413) {
    return {
      status: 413,
      error:
        'This file exceeds the 30 MB web upload limit. Compress the file or upload a smaller PDF/text file and try again.',
      code: 'PAYLOAD_TOO_LARGE',
      isSessionCookieCheck: false,
    };
  }

  if (resp.status === 504 || resp.status === 408) {
    return {
      status: resp.status,
      error:
        'The AI request timed out before finishing. Try a smaller input or click the button again.',
      code: 'GATEWAY_TIMEOUT',
      isSessionCookieCheck: false,
    };
  }

  if (resp.status >= 500) {
    return {
      status: resp.status,
      error:
        'The server was temporarily restarting or busy. Wait 3 seconds and try again.',
      code: 'SERVER_RESTARTING',
      isSessionCookieCheck: false,
    };
  }

  if (lower.includes('<title>studytrack ai') || lower.includes('id="root"')) {
    return {
      status: 503,
      error:
        'The StudyTrack backend API is unreachable on this URL (received the app page instead of API data). Reload the live server preview and try again.',
      code: 'STATIC_FALLBACK_HTML',
      isSessionCookieCheck: false,
    };
  }

  return {
    status: resp.ok ? 502 : resp.status,
    error:
      'Received an unexpected web page instead of API data. Please refresh the page and try again.',
    code: 'UNEXPECTED_HTML_RESPONSE',
    isSessionCookieCheck: false,
  };
}

/**
 * Installs a lightweight global fetch guard for same-origin `/api/*` requests so:
 * 1. Partitioned/session cookies (`credentials: 'include'`) are always attached.
 * 2. Transient gateway/restart HTML responses (502/503/504) auto-retry once.
 * 3. Auth cookie-check redirects (`/__cookie_check.html`) or proxy HTML pages are
 *    never passed raw to `resp.json()` (preventing `Unexpected token '<', "<!doctype "...`).
 */
export function installApiFetchGuard() {
  if (guardInstalled || typeof window === 'undefined' || typeof window.fetch !== 'function') {
    return;
  }
  guardInstalled = true;

  const nativeFetch = window.fetch.bind(window);

  const guardedFetch = async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> => {
    const { isApi, pathname } = isSameOriginApiUrl(input);
    if (!isApi || BINARY_API_PATH_RE.test(pathname)) {
      return nativeFetch(input, init);
    }

    const buildRequestInit = (): RequestInit => {
      if (!init) return { credentials: 'include' };
      return init.credentials ? init : { ...init, credentials: 'include' };
    };

    const canRetryBody =
      !init?.body ||
      typeof init.body === 'string' ||
      init.body instanceof FormData ||
      init.body instanceof URLSearchParams ||
      init.body instanceof Blob ||
      init.body instanceof ArrayBuffer;

    for (let attempt = 0; attempt < 2; attempt++) {
      const resp = await nativeFetch(input, buildRequestInit());
      const contentType = (resp.headers.get('content-type') || '').toLowerCase();
      const redirectedToCookieCheck =
        resp.url.includes('__cookie_check') || resp.url.includes('accounts.google.com');

      const suspectHtml =
        redirectedToCookieCheck ||
        contentType.includes('text/html') ||
        (!contentType.includes('application/json') &&
          !contentType.includes('text/event-stream') &&
          !contentType.includes('audio/') &&
          !contentType.includes('video/') &&
          !contentType.includes('image/') &&
          !contentType.includes('application/zip') &&
          !contentType.includes('application/octet-stream'));

      if (!suspectHtml) {
        return resp;
      }

      // Inspect body safely via clone so legitimate JSON with missing header still passes through
      const clonedText = await resp.clone().text().catch(() => '');
      const isHtml =
        redirectedToCookieCheck ||
        contentType.includes('text/html') ||
        looksLikeHtmlBody(clonedText);

      if (!isHtml) {
        return resp;
      }

      const classified = classifyHtmlApiResponse(resp, clonedText);

      // Retry once automatically on transient gateway/server restart HTML responses
      if (
        attempt === 0 &&
        canRetryBody &&
        !classified.isSessionCookieCheck &&
        (resp.status === 502 || resp.status === 503 || resp.status === 504 || resp.status === 408)
      ) {
        await new Promise((r) => setTimeout(r, 1600));
        continue;
      }

      if (classified.isSessionCookieCheck) {
        window.dispatchEvent(new CustomEvent('studytrack:session-refresh-needed'));
        showSessionRefreshBanner();
      }

      return makeSyntheticJsonErrorResponse(
        classified.status,
        classified.error,
        classified.code,
      );
    }

    return makeSyntheticJsonErrorResponse(
      503,
      'The server could not complete the request. Please try again.',
      'RETRY_EXHAUSTED',
    );
  };

  try {
    const ownDesc = Object.getOwnPropertyDescriptor(window, 'fetch');
    if (!ownDesc || ownDesc.configurable) {
      Object.defineProperty(window, 'fetch', {
        value: guardedFetch,
        configurable: true,
        writable: true,
        enumerable: true,
      });
    } else if (ownDesc.writable) {
      window.fetch = guardedFetch;
    }
  } catch {
    // Window.fetch is non-configurable getter-only in this browser context; safeFetchJson still guards API calls.
  }
}
