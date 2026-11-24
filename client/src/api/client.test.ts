import { describe, expect, it, vi } from 'vitest';
import { ApiError, request } from './client';

function stubFetch(response: Response) {
  const fetchMock = vi.fn(async () => response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('request', () => {
  it('prefixes /api and parses JSON', async () => {
    const fetchMock = stubFetch(new Response(JSON.stringify({ ok: 1 }), { status: 200 }));
    await expect(request('/tasks')).resolves.toEqual({ ok: 1 });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/tasks',
      expect.objectContaining({ headers: { 'Content-Type': 'application/json' } }),
    );
  });

  it('returns undefined for 204', async () => {
    stubFetch(new Response(null, { status: 204 }));
    await expect(request('/tasks/1', { method: 'DELETE' })).resolves.toBeUndefined();
  });

  it('throws ApiError with the server error body', async () => {
    const body = {
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Bad',
        details: [{ path: 'title', message: 'Required' }],
      },
    };
    stubFetch(new Response(JSON.stringify(body), { status: 400 }));
    const error = await request('/tasks').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Bad',
      details: body.error.details,
    });
  });

  it('throws a generic ApiError for non-JSON failures', async () => {
    stubFetch(new Response('gateway down', { status: 502 }));
    await expect(request('/tasks')).rejects.toMatchObject({
      status: 502,
      code: 'UNKNOWN',
      message: 'Request failed with status 502',
    });
  });
});
