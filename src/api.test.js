import { beforeEach, describe, expect, it, vi } from 'vitest';

function jsonResponse(status, body, headers = {}) {
  return new Response(body === null ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
}

let api;
beforeEach(async () => {
  vi.resetModules();
  api = await import('./api.js');
});

describe('api request', () => {
  it('maps a network failure to a readable NETWORK_ERROR', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(api.loginAccount({})).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });

  it('carries the server error message, code and request id', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(422, { error: { message: 'Bad email', code: 'VALIDATION', requestId: 'r-1' } }));
    await expect(api.loginAccount({})).rejects.toMatchObject({ message: 'Bad email', status: 422, code: 'VALIDATION', requestId: 'r-1' });
  });

  it('uses a generic message for a 5xx without a body', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('oops', { status: 502 }));
    await expect(api.loginAccount({})).rejects.toMatchObject({ status: 502, message: expect.stringMatching(/our side/) });
  });

  it('fetches a CSRF token first, then retries once when the token is stale', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse(200, { csrfToken: 'old' }))
      .mockResolvedValueOnce(jsonResponse(403, { error: { code: 'CSRF_INVALID' } }))
      .mockResolvedValueOnce(jsonResponse(200, { csrfToken: 'new' }))
      .mockResolvedValueOnce(jsonResponse(200, { ok: true }));
    await expect(api.startMfaEnrollment()).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(fetchMock.mock.calls[1][1].headers['x-csrf-token']).toBe('old');
    expect(fetchMock.mock.calls[3][1].headers['x-csrf-token']).toBe('new');
  });

  it('does not retry a CSRF failure more than once', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => (
      String(url).endsWith('/csrf') ? jsonResponse(200, { csrfToken: 't' }) : jsonResponse(403, { error: { code: 'CSRF_INVALID' } })
    ));
    await expect(api.startMfaEnrollment()).rejects.toMatchObject({ status: 403 });
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });
});
