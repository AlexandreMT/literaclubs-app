import { CATALOG_SOURCE_TIMEOUT_MS, CatalogErrors } from '@literaclubs/catalog';
import { Logger } from '@nestjs/common';
import { fetchSourceJson } from '../../source-http.provider';

const URL_UNDER_TEST = 'https://example.test/path?q=secret-query';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

describe('fetchSourceJson', () => {
  let fetchSpy: jest.SpiedFunction<typeof fetch>;
  let warnSpy: jest.SpyInstance;

  beforeEach(() => {
    warnSpy = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    fetchSpy = jest.spyOn(globalThis, 'fetch');
  });
  afterEach(() => jest.restoreAllMocks());

  test('a 2xx JSON body is answered as is', async () => {
    fetchSpy.mockResolvedValue(json({ a: 1 }));

    const result = await fetchSourceJson(URL_UNDER_TEST);

    expect(result.isOk).toBe(true);
    expect(result.instance).toEqual({ a: 1 });
  });

  test('sends Accept: application/json, the caller headers and the timeout signal', async () => {
    const signal = AbortSignal.timeout(1);
    const timeoutSpy = jest
      .spyOn(AbortSignal, 'timeout')
      .mockReturnValue(signal);
    fetchSpy.mockResolvedValue(json({}));

    await fetchSourceJson(URL_UNDER_TEST, { 'User-Agent': 'LiteraClubs/1.0' });

    expect(timeoutSpy).toHaveBeenCalledWith(CATALOG_SOURCE_TIMEOUT_MS);
    expect(fetchSpy).toHaveBeenCalledWith(URL_UNDER_TEST, {
      headers: { Accept: 'application/json', 'User-Agent': 'LiteraClubs/1.0' },
      signal,
    });
  });

  test.each([
    ['an abort', new DOMException('aborted', 'AbortError')],
    ['a timeout', new DOMException('timed out', 'TimeoutError')],
    ['a network error', new TypeError('fetch failed')],
  ])('%s answers CATALOG_SOURCE_UNAVAILABLE', async (_name, error) => {
    fetchSpy.mockRejectedValue(error);

    const result = await fetchSourceJson(URL_UNDER_TEST);

    expect(result.errors).toEqual([CatalogErrors.CATALOG_SOURCE_UNAVAILABLE]);
    expect(warnSpy).toHaveBeenCalledTimes(1);
    const message = String(warnSpy.mock.calls[0][0]);
    expect(message).toContain('example.test');
    expect(message).toContain((error as Error).name);
    expect(message).not.toContain('secret-query');
  });

  test('a 404 answers ok(null)', async () => {
    fetchSpy.mockResolvedValue(json({}, 404));

    const result = await fetchSourceJson(URL_UNDER_TEST);

    expect(result.isOk).toBe(true);
    expect(result.instance).toBeNull();
  });

  test('a status in absentStatuses answers ok(null)', async () => {
    fetchSpy.mockResolvedValue(json({}, 400));

    const result = await fetchSourceJson(URL_UNDER_TEST, {}, [400]);

    expect(result.isOk).toBe(true);
    expect(result.instance).toBeNull();
  });

  test('another non-2xx status answers CATALOG_SOURCE_UNAVAILABLE', async () => {
    fetchSpy.mockResolvedValue(json({}, 500));

    const result = await fetchSourceJson(URL_UNDER_TEST, {
      'User-Agent': 'LiteraClubs/1.0 (me@example.org)',
    });

    expect(result.errors).toEqual([CatalogErrors.CATALOG_SOURCE_UNAVAILABLE]);
    const message = String(warnSpy.mock.calls[0][0]);
    expect(message).toContain('example.test');
    expect(message).toContain('500');
    expect(message).not.toContain('secret-query');
    expect(message).not.toContain('me@example.org');
  });

  test('a body that is not JSON answers CATALOG_SOURCE_UNAVAILABLE', async () => {
    fetchSpy.mockResolvedValue(new Response('<html>', { status: 200 }));

    const result = await fetchSourceJson(URL_UNDER_TEST);

    expect(result.errors).toEqual([CatalogErrors.CATALOG_SOURCE_UNAVAILABLE]);
    expect(String(warnSpy.mock.calls[0][0])).toContain('example.test');
  });

  test('success, 404 and absent statuses log nothing', async () => {
    fetchSpy
      .mockResolvedValueOnce(json({}))
      .mockResolvedValueOnce(json({}, 404));

    await fetchSourceJson(URL_UNDER_TEST);
    await fetchSourceJson(URL_UNDER_TEST);

    expect(warnSpy).not.toHaveBeenCalled();
  });
});
