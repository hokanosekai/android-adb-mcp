import { afterEach, describe, expect, test } from 'bun:test';
import {
  encodeH264WsFrame,
  encodePngWsFrame,
  extractAvcCodecString,
  parsePngDimensions,
  SCRCPY_CODEC_H264,
  ScrcpyVideoParser,
} from '../src/stream/scrcpy-protocol.ts';
import {
  startScreenStream,
  type ScreenMeta,
  type StreamTcpSocket,
} from '../src/stream/scrcpy-stream.ts';
import { startLiveLogcatStream } from '../src/stream/logcat-stream.ts';
import {
  createAdbWsServer,
  type AdbWsServer,
  type WsInputMessage,
} from '../src/stream/ws-server.ts';

function buildScrcpyStreamBytes(opts: {
  deviceName: string;
  width: number;
  height: number;
  packets: Array<{
    isConfig?: boolean;
    isKeyframe?: boolean;
    ptsUs: bigint;
    payload: Uint8Array;
  }>;
}): Uint8Array {
  const parts: Uint8Array[] = [];

  // 1-byte dummy byte
  parts.push(new Uint8Array([0x00]));

  // 64-byte UTF-8 null-padded device name
  const nameBuf = new Uint8Array(64);
  const encodedName = new TextEncoder().encode(opts.deviceName);
  nameBuf.set(encodedName.subarray(0, 63), 0);
  parts.push(nameBuf);

  // 12-byte codec meta: codecId + width + height
  const metaBuf = new Uint8Array(12);
  const metaView = new DataView(metaBuf.buffer);
  metaView.setUint32(0, SCRCPY_CODEC_H264, false);
  metaView.setUint32(4, opts.width, false);
  metaView.setUint32(8, opts.height, false);
  parts.push(metaBuf);

  for (const pkt of opts.packets) {
    const hdr = new Uint8Array(12);
    const view = new DataView(hdr.buffer);
    let ptsAndFlags = pkt.ptsUs;
    if (pkt.isConfig) ptsAndFlags |= 1n << 63n;
    if (pkt.isKeyframe) ptsAndFlags |= 1n << 62n;
    view.setBigUint64(0, ptsAndFlags, false);
    view.setUint32(8, pkt.payload.byteLength, false);
    parts.push(hdr, pkt.payload);
  }

  const total = parts.reduce((sum, p) => sum + p.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.byteLength;
  }
  return out;
}

function makeFakePng(width: number, height: number): Uint8Array {
  const png = new Uint8Array(33);
  // PNG signature
  png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  const view = new DataView(png.buffer);
  view.setUint32(8, 13, false); // IHDR length
  png.set([0x49, 0x48, 0x44, 0x52], 12); // "IHDR"
  view.setUint32(16, width, false);
  view.setUint32(20, height, false);
  png[24] = 8; // bit depth
  png[25] = 6; // RGBA
  return png;
}

function connectWsClient(
  url: string,
  headers?: Record<string, string>,
): Promise<{
  ws: WebSocket;
  messages: Array<string | Uint8Array>;
  waitForCount: (count: number, timeoutMs?: number) => Promise<void>;
  close: () => Promise<void>;
}> {
  return new Promise((resolve, reject) => {
    const ws = headers ? new WebSocket(url, { headers } as never) : new WebSocket(url);
    ws.binaryType = 'arraybuffer';

    const messages: Array<string | Uint8Array> = [];
    const waiters: Array<() => void> = [];

    const notify = () => {
      const pending = waiters.splice(0, waiters.length);
      for (const cb of pending) {
        cb();
      }
    };

    ws.addEventListener('message', (event) => {
      if (typeof event.data === 'string') {
        messages.push(event.data);
      } else if (event.data instanceof ArrayBuffer) {
        messages.push(new Uint8Array(event.data));
      }
      notify();
    });

    const onOpen = () => {
      ws.removeEventListener('error', onError);
      resolve({
        ws,
        messages,
        waitForCount(count, timeoutMs = 2000) {
          if (messages.length >= count) return Promise.resolve();
          return new Promise<void>((res, rej) => {
            const timer = setTimeout(() => {
              rej(new Error(`Timed out waiting for ${count} WS messages (got ${messages.length})`));
            }, timeoutMs);
            const check = () => {
              if (messages.length >= count) {
                clearTimeout(timer);
                res();
              } else {
                waiters.push(check);
              }
            };
            waiters.push(check);
          });
        },
        close() {
          if (ws.readyState === WebSocket.CLOSED) return Promise.resolve();
          return new Promise<void>((res) => {
            ws.addEventListener('close', () => res(), { once: true });
            ws.close();
          });
        },
      });
    };

    const onError = () => {
      reject(new Error('WebSocket failed to connect'));
    };

    ws.addEventListener('open', onOpen, { once: true });
    ws.addEventListener('error', onError, { once: true });
  });
}

describe('scrcpy-protocol', () => {
  test('ScrcpyVideoParser handles arbitrary 1-byte and multi-packet TCP fragmentation', () => {
    const sps = new Uint8Array([0x00, 0x00, 0x00, 0x01, 0x67, 0x64, 0x00, 0x28, 0xac]);
    const idr = new Uint8Array([0x00, 0x00, 0x00, 0x01, 0x65, 0x88, 0x84]);
    const delta = new Uint8Array([0x00, 0x00, 0x01, 0x41, 0x9a, 0x22]);

    const raw = buildScrcpyStreamBytes({
      deviceName: 'Pixel 9 Pro',
      width: 1080,
      height: 2400,
      packets: [
        { isConfig: true, isKeyframe: false, ptsUs: 0n, payload: sps },
        { isConfig: false, isKeyframe: true, ptsUs: 123_456n, payload: idr },
        { isConfig: false, isKeyframe: false, ptsUs: 156_789n, payload: delta },
      ],
    });

    // Feed 1 byte at a time
    const parser1 = new ScrcpyVideoParser();
    const events1 = [];
    for (let i = 0; i < raw.byteLength; i += 1) {
      events1.push(...parser1.push(raw.subarray(i, i + 1)));
    }

    expect(events1).toHaveLength(4);
    expect(events1[0]).toEqual({
      type: 'meta',
      meta: {
        deviceName: 'Pixel 9 Pro',
        codecId: SCRCPY_CODEC_H264,
        codecName: 'h264',
        width: 1080,
        height: 2400,
      },
    });
    expect(events1[1]).toEqual({
      type: 'packet',
      packet: { isConfig: true, isKeyframe: false, ptsUs: 0n, payload: sps },
    });
    expect(events1[2]).toEqual({
      type: 'packet',
      packet: { isConfig: false, isKeyframe: true, ptsUs: 123_456n, payload: idr },
    });
    expect(events1[3]).toEqual({
      type: 'packet',
      packet: { isConfig: false, isKeyframe: false, ptsUs: 156_789n, payload: delta },
    });

    // Feed all at once
    const parser2 = new ScrcpyVideoParser();
    const events2 = parser2.push(raw);
    expect(events2).toEqual(events1);
  });

  test('ScrcpyVideoParser supports scrcpy v5+ 4-byte codecId, size packets (including rotation), and shifted flags', () => {
    const sps = new Uint8Array([0x00, 0x00, 0x00, 0x01, 0x67, 0x64, 0x00, 0x1f]);
    const idr = new Uint8Array([0x00, 0x00, 0x00, 0x01, 0x65, 0x88]);
    const delta = new Uint8Array([0x00, 0x00, 0x00, 0x01, 0x41, 0x9a]);

    const nameBuf = new Uint8Array(64);
    nameBuf.set(new TextEncoder().encode('CPH2251'), 0);

    const codecBuf = new Uint8Array(4);
    new DataView(codecBuf.buffer).setUint32(0, SCRCPY_CODEC_H264, false);

    const makeSizePacket = (w: number, h: number) => {
      const buf = new Uint8Array(12);
      const v = new DataView(buf.buffer);
      v.setUint32(0, 0x80000000, false);
      v.setUint32(4, w, false);
      v.setUint32(8, h, false);
      return buf;
    };

    const makeV5Frame = (flags: { isConfig?: boolean; isKeyframe?: boolean; ptsUs: bigint }, payload: Uint8Array) => {
      const hdr = new Uint8Array(12);
      const v = new DataView(hdr.buffer);
      let ptsAndFlags = flags.ptsUs;
      if (flags.isConfig) ptsAndFlags |= 1n << 62n;
      if (flags.isKeyframe) ptsAndFlags |= 1n << 61n;
      v.setBigUint64(0, ptsAndFlags, false);
      v.setUint32(8, payload.byteLength, false);
      const out = new Uint8Array(12 + payload.byteLength);
      out.set(hdr, 0);
      out.set(payload, 12);
      return out;
    };

    const parts = [
      new Uint8Array([0x00]),
      nameBuf,
      codecBuf,
      makeSizePacket(320, 720),
      makeV5Frame({ isConfig: true, ptsUs: 0n }, sps),
      makeV5Frame({ isKeyframe: true, ptsUs: 42_000n }, idr),
      makeSizePacket(720, 320),
      makeV5Frame({ ptsUs: 75_000n }, delta),
    ];
    const total = parts.reduce((sum, p) => sum + p.byteLength, 0);
    const raw = new Uint8Array(total);
    let offset = 0;
    for (const p of parts) {
      raw.set(p, offset);
      offset += p.byteLength;
    }

    const parser = new ScrcpyVideoParser({ protocol: 'v5' });
    const events = [];
    for (let i = 0; i < raw.length; i += 7) {
      events.push(...parser.push(raw.subarray(i, i + 7)));
    }

    expect(events).toEqual([
      { type: 'meta', meta: { deviceName: 'CPH2251', codecId: SCRCPY_CODEC_H264, codecName: 'h264', width: 320, height: 720 } },
      { type: 'packet', packet: { isConfig: true, isKeyframe: false, ptsUs: 0n, payload: sps } },
      { type: 'packet', packet: { isConfig: false, isKeyframe: true, ptsUs: 42_000n, payload: idr } },
      { type: 'meta', meta: { deviceName: 'CPH2251', codecId: SCRCPY_CODEC_H264, codecName: 'h264', width: 720, height: 320 } },
      { type: 'packet', packet: { isConfig: false, isKeyframe: false, ptsUs: 75_000n, payload: delta } },
    ]);
  });

  test('ScrcpyVideoParser rejects packets larger than configured limit', () => {
    const parser = new ScrcpyVideoParser({ maxPacketBytes: 1024 });
    const raw = buildScrcpyStreamBytes({
      deviceName: 'TestDevice',
      width: 720,
      height: 1280,
      packets: [{ ptsUs: 10n, payload: new Uint8Array(2048) }],
    });
    expect(() => parser.push(raw)).toThrow(/exceeds max limit/i);
  });

  test('extractAvcCodecString extracts High and Baseline profiles and falls back safely', () => {
    // 4-byte start code, High Profile (0x64 0x00 0x28)
    const highSps = new Uint8Array([0x00, 0x00, 0x00, 0x01, 0x67, 0x64, 0x00, 0x28, 0xac, 0xd9]);
    expect(extractAvcCodecString(highSps)).toBe('avc1.640028');

    // Preceded by AUD NAL unit, 3-byte start code, Baseline Profile (0x42 0xE0 0x1F)
    const audPlusBaselineSps = new Uint8Array([
      0x00, 0x00, 0x00, 0x01, 0x09, 0xf0,
      0x00, 0x00, 0x01, 0x67, 0x42, 0xe0, 0x1f, 0x8c,
    ]);
    expect(extractAvcCodecString(audPlusBaselineSps)).toBe('avc1.42E01F');

    // No SPS present -> fallback
    expect(extractAvcCodecString(new Uint8Array([0x00, 0x00, 0x01, 0x68, 0xeb, 0xe3]))).toBe(
      'avc1.640028',
    );
  });

  test('encodeH264WsFrame and encodePngWsFrame match wire format', () => {
    const cfgPayload = new Uint8Array([0x00, 0x00, 0x00, 0x01, 0x67, 0x64, 0x00, 0x28]);
    const cfgFrame = encodeH264WsFrame({
      isConfig: true,
      isKeyframe: false,
      ptsUs: 999n,
      payload: cfgPayload,
    });
    expect(cfgFrame[0]).toBe(0x01);
    expect(cfgFrame[1]).toBe(0x01);
    expect(new DataView(cfgFrame.buffer).getBigUint64(2, false)).toBe(0n);
    expect(cfgFrame.subarray(10)).toEqual(cfgPayload);

    const keyPayload = new Uint8Array([0x00, 0x00, 0x01, 0x65, 0xaa]);
    const keyFrame = encodeH264WsFrame({
      isConfig: false,
      isKeyframe: true,
      ptsUs: 42_000_000n,
      payload: keyPayload,
    });
    expect(keyFrame[0]).toBe(0x01);
    expect(keyFrame[1]).toBe(0x02);
    expect(new DataView(keyFrame.buffer).getBigUint64(2, false)).toBe(42_000_000n);
    expect(keyFrame.subarray(10)).toEqual(keyPayload);

    const png = makeFakePng(1080, 2340);
    const pngFrame = encodePngWsFrame(png);
    expect(pngFrame[0]).toBe(0x02);
    expect(pngFrame.subarray(1)).toEqual(png);
  });

  test('parsePngDimensions reads IHDR width/height and rejects invalid buffers', () => {
    expect(parsePngDimensions(makeFakePng(1080, 2400))).toEqual({ width: 1080, height: 2400 });
    expect(parsePngDimensions(new Uint8Array([1, 2, 3]))).toBeNull();
    expect(parsePngDimensions(new Uint8Array(32))).toBeNull();
  });
});

describe('ws-server', () => {
  const activeServers: AdbWsServer[] = [];

  afterEach(async () => {
    while (activeServers.length > 0) {
      const srv = activeServers.pop()!;
      await srv.close();
    }
  });

  test('enforces loopback Host (403), timing-safe token (401), and accepts Origin: null & sandboxed origins (101)', async () => {
    const server = createAdbWsServer();
    activeServers.push(server);

    expect(server.port).toBeGreaterThan(0);
    expect(server.connectOrigin).toBe(`ws://127.0.0.1:${server.port}`);
    expect(server.token).toMatch(/^[0-9a-f]{64}$/);
    expect(server.wsUrl).toBe(`ws://127.0.0.1:${server.port}/ws?token=${server.token}`);

    const baseHttp = `http://127.0.0.1:${server.port}`;

    // Missing token -> 401
    const noTokenRes = await fetch(`${baseHttp}/ws`);
    expect(noTokenRes.status).toBe(401);

    // Wrong token (same length) -> 401
    const badToken = `${server.token.slice(0, -1)}${server.token.endsWith('0') ? '1' : '0'}`;
    const badTokenRes = await fetch(`${baseHttp}/ws?token=${badToken}`);
    expect(badTokenRes.status).toBe(401);

    // Wrong Host header -> 403
    const badHostRes = await fetch(`${baseHttp}/ws?token=${server.token}`, {
      headers: { Host: 'evil.example:80' },
    });
    expect(badHostRes.status).toBe(403);

    // Valid token + Origin: null -> 101
    const nullOriginClient = await connectWsClient(server.wsUrl, { Origin: 'null' });
    await nullOriginClient.close();

    // Valid token + sandboxed iframe Origin -> 101
    const sandboxClient = await connectWsClient(server.wsUrl, {
      Origin: 'https://sandbox.example',
    });
    await sandboxClient.close();
  });

  test('refcounts screen & logcat producers, replays cached meta+config to late joiner, and stops at 0', async () => {
    let screenStartCount = 0;
    let screenStopCount = 0;
    let logcatStartCount = 0;
    let logcatStopCount = 0;
    let screenCallbacks: Parameters<NonNullable<NonNullable<Parameters<typeof createAdbWsServer>[0]>['startScreenStream']>>[1] | null =
      null;
    let logcatCallbacks: Parameters<NonNullable<NonNullable<Parameters<typeof createAdbWsServer>[0]>['startLogcatStream']>>[1] | null =
      null;

    const server = createAdbWsServer({
      startScreenStream(_opts, callbacks) {
        screenStartCount += 1;
        screenCallbacks = callbacks;
        queueMicrotask(() => {
          callbacks.onMeta({
            mode: 'h264',
            width: 720,
            height: 1600,
            codec: 'avc1.640028',
          });
          callbacks.onFrame(
            encodeH264WsFrame({
              isConfig: true,
              isKeyframe: false,
              ptsUs: 0n,
              payload: new Uint8Array([0x00, 0x00, 0x00, 0x01, 0x67, 0x64, 0x00, 0x28]),
            }),
            { isConfig: true },
          );
          callbacks.onFrame(
            encodeH264WsFrame({
              isConfig: false,
              isKeyframe: true,
              ptsUs: 1000n,
              payload: new Uint8Array([0x00, 0x00, 0x00, 0x01, 0x65, 0x01]),
            }),
            { isKeyframe: true },
          );
        });
        return {
          async stop() {
            screenStopCount += 1;
          },
        };
      },
      startLogcatStream(_opts, callbacks) {
        logcatStartCount += 1;
        logcatCallbacks = callbacks;
        queueMicrotask(() => {
          callbacks.onBatch(['12-08 10:00:00.000  1000  1000 I MyApp: started']);
        });
        return {
          async stop() {
            logcatStopCount += 1;
          },
        };
      },
    });
    activeServers.push(server);

    const client1 = await connectWsClient(server.wsUrl);
    client1.ws.send(JSON.stringify({ type: 'subscribe_screen', serial: 'ser-1' }));
    client1.ws.send(JSON.stringify({ type: 'subscribe_logcat', serial: 'ser-1' }));

    await client1.waitForCount(4); // screen_meta + config + keyframe + logcat_batch
    expect(screenStartCount).toBe(1);
    expect(logcatStartCount).toBe(1);

    const metaMsg = JSON.parse(client1.messages[0] as string);
    expect(metaMsg).toEqual({
      type: 'screen_meta',
      serial: 'ser-1',
      mode: 'h264',
      width: 720,
      height: 1600,
      codec: 'avc1.640028',
    });
    expect((client1.messages[1] as Uint8Array)[0]).toBe(0x01);
    expect((client1.messages[1] as Uint8Array)[1]).toBe(0x01);
    expect((client1.messages[2] as Uint8Array)[0]).toBe(0x01);
    expect((client1.messages[2] as Uint8Array)[1]).toBe(0x02);

    // Late-joining 2nd client subscribes to same serial -> NO new producer started, receives cached meta + config
    const client2 = await connectWsClient(server.wsUrl);
    client2.ws.send(JSON.stringify({ type: 'subscribe_screen', serial: 'ser-1' }));
    client2.ws.send(JSON.stringify({ type: 'subscribe_logcat', serial: 'ser-1' }));

    await client2.waitForCount(2);
    expect(screenStartCount).toBe(1);
    expect(logcatStartCount).toBe(1);

    expect(JSON.parse(client2.messages[0] as string)).toEqual(metaMsg);
    expect((client2.messages[1] as Uint8Array)[0]).toBe(0x01);
    expect((client2.messages[1] as Uint8Array)[1]).toBe(0x01);

    // Emit another logcat batch & frame; both receive
    logcatCallbacks!.onBatch(['12-08 10:00:01.000  1000  1000 D MyApp: tick']);
    screenCallbacks!.onFrame(
      encodeH264WsFrame({
        isConfig: false,
        isKeyframe: false,
        ptsUs: 2000n,
        payload: new Uint8Array([0x00, 0x00, 0x01, 0x41]),
      }),
      {},
    );
    await client2.waitForCount(4);

    // Disconnect client1 -> producers stay alive!
    await client1.close();
    await Bun.sleep(20);
    expect(screenStopCount).toBe(0);
    expect(logcatStopCount).toBe(0);

    // Disconnect client2 -> refcount hits 0, producers stop immediately!
    await client2.close();
    await Bun.sleep(20);
    expect(screenStopCount).toBe(1);
    expect(logcatStopCount).toBe(1);
  });

  test('pauseForRecording stops producer & broadcasts screen_paused, resumeAfterRecording restarts for attached subscribers', async () => {
    let starts = 0;
    let stops = 0;

    const server = createAdbWsServer({
      startScreenStream(_opts, callbacks) {
        starts += 1;
        queueMicrotask(() => {
          callbacks.onMeta({ mode: 'png', width: 540, height: 960 });
        });
        return {
          async stop() {
            stops += 1;
          },
        };
      },
    });
    activeServers.push(server);

    const client = await connectWsClient(server.wsUrl);
    client.ws.send(JSON.stringify({ type: 'subscribe_screen', serial: 'emu-5554' }));
    await client.waitForCount(1);
    expect(starts).toBe(1);

    await server.pauseForRecording('emu-5554');
    await client.waitForCount(2);
    expect(stops).toBe(1);
    expect(JSON.parse(client.messages[1] as string)).toEqual({
      type: 'screen_paused',
      serial: 'emu-5554',
      reason: 'recording',
    });

    await server.resumeAfterRecording('emu-5554');
    await client.waitForCount(3);
    expect(starts).toBe(2);
    expect(JSON.parse(client.messages[2] as string)).toEqual({
      type: 'screen_meta',
      serial: 'emu-5554',
      mode: 'png',
      width: 540,
      height: 960,
    });

    // If client disconnects while paused, resumeAfterRecording should NOT restart producer
    await server.pauseForRecording('emu-5554');
    expect(stops).toBe(2);
    await client.close();
    await Bun.sleep(20);
    await server.resumeAfterRecording('emu-5554');
    expect(starts).toBe(2);
  });

  test('live logcat stream redacts secrets before sending logcat_batch and routes input & device_state', async () => {
    const receivedInputs: WsInputMessage[] = [];
    let killed = false;

    const server = createAdbWsServer({
      onInput(msg) {
        receivedInputs.push(msg);
      },
      startLogcatStream(opts, callbacks) {
        return startLiveLogcatStream(opts, callbacks, {
          batchIntervalMs: 25,
          processRun: async (argv) => {
            if (argv.includes('pidof')) return { stdout: '4242\n', stderr: '', exitCode: 0, code: 0, isStdoutTruncated: false, isStderrTruncated: false };
            if (argv.includes('getprop')) return { stdout: '34\n', stderr: '', exitCode: 0, code: 0, isStdoutTruncated: false, isStderrTruncated: false };
            return { stdout: '', stderr: '', exitCode: 0, code: 0, isStdoutTruncated: false, isStderrTruncated: false };
          },
          spawn: () => ({
            kill() {
              killed = true;
            },
            async *[Symbol.asyncIterator]() {
              yield '12-08 11:00:00.000  4242  4242 D Auth: Authorization: Bearer sk-secret-1234567890abcdef123456\n';
              yield '12-08 11:00:00.010  4242  4242 V Auth: verbose skipped at D level\n';
              yield '12-08 11:00:00.020  4242  4242 E Api: key=sk-1234567890abcdefghijklmnopqrstuvwxyz\n';
              while (!killed) {
                await Bun.sleep(20);
              }
            },
          }),
        });
      },
    });
    activeServers.push(server);

    const client = await connectWsClient(server.wsUrl);
    client.ws.send(
      JSON.stringify({
        type: 'subscribe_logcat',
        serial: 'ser-secret',
        package: 'com.example.app',
        tags: ['Auth:V', 'Api:E'],
        level: 'D',
      }),
    );

    await client.waitForCount(1);
    const batch = JSON.parse(client.messages[0] as string);
    expect(batch.type).toBe('logcat_batch');
    expect(batch.serial).toBe('ser-secret');
    expect(batch.lines).toHaveLength(2);
    expect(batch.lines[0]).toContain('Authorization: Bearer [REDACTED:bearer]');
    expect(batch.lines[0]).not.toContain('sk-secret-1234567890abcdef123456');
    expect(batch.lines[1]).toContain('key=[REDACTED:openai-key]');
    expect(batch.lines[1]).not.toContain('sk-1234567890abcdefghijklmnopqrstuvwxyz');

    client.ws.send(
      JSON.stringify({ type: 'input', serial: 'ser-secret', action: 'tap', x: 100.4, y: 250.8 }),
    );
    client.ws.send(
      JSON.stringify({
        type: 'input',
        serial: 'ser-secret',
        action: 'swipe',
        x: 100,
        y: 800,
        x2: 100,
        y2: 200,
        durationMs: 300,
      }),
    );
    client.ws.send(JSON.stringify({ type: 'input', serial: 'ser-secret', action: 'key', key: 'BACK' }));
    client.ws.send(JSON.stringify({ type: 'input', serial: 'ser-secret', action: 'text', text: 'Bonjour ça va ?' }));

    server.broadcastDeviceState('ser-secret', 'device');
    await client.waitForCount(2);
    expect(JSON.parse(client.messages[1] as string)).toEqual({
      type: 'device_state',
      serial: 'ser-secret',
      status: 'device',
    });

    await Bun.sleep(20);
    expect(receivedInputs).toEqual([
      { type: 'input', serial: 'ser-secret', action: 'tap', x: 100, y: 251 },
      {
        type: 'input',
        serial: 'ser-secret',
        action: 'swipe',
        x: 100,
        y: 800,
        x2: 100,
        y2: 200,
        durationMs: 300,
      },
      { type: 'input', serial: 'ser-secret', action: 'key', key: 'BACK' },
      { type: 'input', serial: 'ser-secret', action: 'text', text: 'Bonjour ça va ?' },
    ]);

    await client.close();
    await Bun.sleep(30);
    expect(killed).toBe(true);
  });
});

describe('scrcpy-stream', () => {
  test('streams H.264 over scrcpy-server and cleans up process, socket, and adb forward on stop', async () => {
    const commands: string[][] = [];
    let killed = false;
    let socketDestroyed = false;
    let connectAttempts = 0;

    const sps = new Uint8Array([0x00, 0x00, 0x00, 0x01, 0x67, 0x42, 0xe0, 0x1f, 0x8c]);
    const idr = new Uint8Array([0x00, 0x00, 0x00, 0x01, 0x65, 0x99, 0x11]);
    const payloadStream = buildScrcpyStreamBytes({
      deviceName: 'Pixel 8',
      width: 1080,
      height: 2400,
      packets: [
        { isConfig: true, ptsUs: 0n, payload: sps },
        { isKeyframe: true, ptsUs: 55_000n, payload: idr },
      ],
    });

    const metas: ScreenMeta[] = [];
    const frames: Uint8Array[] = [];
    const errors: string[] = [];

    const handle = startScreenStream(
      { serial: 'ser-h264', maxSize: 720, maxFps: 30 },
      {
        onMeta: (m) => metas.push(m),
        onFrame: (f) => frames.push(f),
        onError: (e) => errors.push(e),
      },
      {
        fileExists: async (p) => p === '/usr/share/scrcpy/scrcpy-server',
        retryDelayMs: 5,
        processRun: async (argv) => {
          commands.push(argv);
          if (argv[0] === 'scrcpy' && argv[1] === '--version') {
            return { stdout: 'scrcpy 3.1 <https://github.com/Genymobile/scrcpy>\n', stderr: '', exitCode: 0, code: 0, isStdoutTruncated: false, isStderrTruncated: false };
          }
          if (argv.includes('forward') && argv.includes('tcp:0')) {
            return { stdout: '27199\n', stderr: '', exitCode: 0, code: 0, isStdoutTruncated: false, isStderrTruncated: false };
          }
          return { stdout: '', stderr: '', exitCode: 0, code: 0, isStdoutTruncated: false, isStderrTruncated: false };
        },
        spawnBackground: (argv) => {
          commands.push(argv);
          return {
            kill: () => {
              killed = true;
            },
            exited: new Promise<number>(() => {}),
          };
        },
        connectTcp: async (port, host): Promise<StreamTcpSocket> => {
          expect(port).toBe(27199);
          expect(host).toBe('127.0.0.1');
          connectAttempts += 1;
          if (connectAttempts === 1) {
            throw new Error('ECONNREFUSED');
          }
          let dataCb: ((chunk: Uint8Array) => void) | null = null;
          return {
            onData(cb) {
              dataCb = cb;
              // Emit fragmented chunks once handler is attached
              queueMicrotask(() => {
                dataCb?.(payloadStream.subarray(0, 70));
                dataCb?.(payloadStream.subarray(70));
              });
            },
            onClose() {},
            onError() {},
            destroy() {
              socketDestroyed = true;
            },
          };
        },
      },
    );

    await Bun.sleep(50);

    expect(errors).toEqual([]);
    expect(connectAttempts).toBe(2);
    expect(metas).toEqual([
      { mode: 'h264', width: 1080, height: 2400, codec: 'avc1.42E01F' },
    ]);
    expect(frames).toHaveLength(2);
    expect(frames[0][0]).toBe(0x01);
    expect(frames[0][1]).toBe(0x01);
    expect(frames[1][0]).toBe(0x01);
    expect(frames[1][1]).toBe(0x02);

    await handle.stop();
    expect(killed).toBe(true);
    expect(socketDestroyed).toBe(true);
    expect(
      commands.some(
        (argv) =>
          argv[0] === 'adb' &&
          argv[1] === '-s' &&
          argv[2] === 'ser-h264' &&
          argv.includes('forward') &&
          argv.includes('--remove') &&
          argv.includes('tcp:27199'),
      ),
    ).toBe(true);
  });

  test('automatically falls back to PNG screencap mode when scrcpy-server is missing and stops cleanly', async () => {
    const metas: ScreenMeta[] = [];
    const frames: Uint8Array[] = [];
    const errors: string[] = [];
    const fakePng = makeFakePng(1080, 1920);
    let captureCalls = 0;

    const handle = startScreenStream(
      { serial: 'ser-png', pngFps: 10 },
      {
        onMeta: (m) => metas.push(m),
        onFrame: (f) => frames.push(f),
        onError: (e) => errors.push(e),
      },
      {
        fileExists: async () => false,
        pngIntervalMs: 15,
        execRaw: async (argv) => {
          captureCalls += 1;
          expect(argv).toEqual(['adb', '-s', 'ser-png', 'exec-out', 'screencap', '-p']);
          return { ok: true, stdout: fakePng };
        },
      },
    );

    await Bun.sleep(60);
    await handle.stop();
    const callsAtStop = captureCalls;
    await Bun.sleep(40);

    expect(errors).toEqual([]);
    expect(metas).toEqual([{ mode: 'png', width: 1080, height: 1920 }]);
    expect(frames.length).toBeGreaterThanOrEqual(2);
    expect(frames[0][0]).toBe(0x02);
    expect(frames[0].subarray(1)).toEqual(fakePng);
    expect(captureCalls).toBe(callsAtStop);
  });

  test('falls back to PNG screencap when scrcpy-server TCP handshake fails before video', async () => {
    const metas: ScreenMeta[] = [];
    const frames: Uint8Array[] = [];
    const removedForwards: string[][] = [];
    const fakePng = makeFakePng(720, 1280);

    const handle = startScreenStream(
      { serial: 'ser-fail', pngFps: 10 },
      {
        onMeta: (m) => metas.push(m),
        onFrame: (f) => frames.push(f),
        onError: () => {},
      },
      {
        fileExists: async () => true,
        connectTimeoutMs: 40,
        retryDelayMs: 10,
        pngIntervalMs: 15,
        processRun: async (argv) => {
          if (argv.includes('--version')) {
            return { stdout: 'scrcpy 3.1\n', stderr: '', exitCode: 0, code: 0, isStdoutTruncated: false, isStderrTruncated: false };
          }
          if (argv.includes('tcp:0')) {
            return { stdout: '27200\n', stderr: '', exitCode: 0, code: 0, isStdoutTruncated: false, isStderrTruncated: false };
          }
          if (argv.includes('--remove')) {
            removedForwards.push(argv);
          }
          return { stdout: '', stderr: '', exitCode: 0, code: 0, isStdoutTruncated: false, isStderrTruncated: false };
        },
        spawnBackground: () => ({
          kill() {},
          exited: Promise.resolve(1),
        }),
        connectTcp: async () => {
          throw new Error('ECONNREFUSED');
        },
        execRaw: async () => ({ ok: true, stdout: fakePng }),
      },
    );

    await Bun.sleep(80);
    await handle.stop();

    expect(metas).toEqual([{ mode: 'png', width: 720, height: 1280 }]);
    expect(frames.length).toBeGreaterThanOrEqual(1);
    expect(frames[0][0]).toBe(0x02);
    expect(removedForwards.length).toBe(1);
  });
});
