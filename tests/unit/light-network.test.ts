import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { expect, it, vi } from 'vitest';
import { fetchImage } from '../../src/main/remote-images';

const { dns, get } = vi.hoisted(() => ({dns:vi.fn(), get:vi.fn()}));
vi.mock('node:dns/promises', () => ({lookup:dns}));
vi.mock('node:https', () => ({get}));

it('valida la resolución, fija la IP y rechaza redirecciones sin salir a la red', async () => {
  const url = 'https://cdn.example/a.png';
  const signal = new AbortController().signal;
  dns.mockResolvedValueOnce({address:'127.0.0.1', family:4});
  expect(await fetchImage(url, signal)).toEqual({ ok: false, reason: 'error' });
  expect(get).not.toHaveBeenCalled();
  dns.mockResolvedValue({address:'8.8.8.8',family:4});
  for (const code of [302, 200]) {
    get.mockImplementationOnce((_url, _options, cb) => {
      const stream = Readable.from([Buffer.from('image')]);
      cb(Object.assign(stream, {statusCode:code, headers:{'content-type':'image/png',location:'https://other.example'}}));
      return new EventEmitter();
    });
    const result = await fetchImage(url, signal);
    expect(result).toEqual(code === 200
      ? { ok: true, dataUri: 'data:image/png;base64,aW1hZ2U=' }
      : { ok: false, reason: 'error' });
  }
  expect(get).toHaveBeenCalledTimes(2);
  const [target, options] = get.mock.calls[1]!;
  expect(target.href).toBe(url);
  expect(Object.keys(options.headers)).toEqual(['Accept']);
  const reply = vi.fn();
  options.lookup(target.hostname, {}, reply);
  expect(reply).toHaveBeenCalledWith(null, '8.8.8.8', 4);
});
