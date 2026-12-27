/**
 * Minimal, zero-dependency MQTT 3.1.1 over WebSocket (`wss://`) client.
 * Implements only the 5 control packets needed for real-time room relay:
 *   CONNECT (with Last Will), CONNACK, SUBSCRIBE, PUBLISH (QoS 0), PINGREQ, DISCONNECT.
 * Keeps bundle size tiny (~2 kB gzip), requires zero Node polyfills, and traverses
 * every home Wi-Fi, campus firewall, and 4G/5G mobile NAT cleanly over WSS.
 */

export interface MqttWsOptions {
  urls: string[];
  clientId: string;
  willTopic?: string;
  willPayload?: string;
  keepAliveSec?: number;
  connectTimeoutMs?: number;
  onOpen: (brokerUrl: string) => void;
  onMessage: (topic: string, payload: string) => void;
  onClose: (reason: string) => void;
  onError?: (err: string) => void;
}

const textEnc = new TextEncoder();
const textDec = new TextDecoder();

function encodeUtf8String(str: string): Uint8Array {
  const bytes = textEnc.encode(str);
  const out = new Uint8Array(2 + bytes.length);
  out[0] = (bytes.length >> 8) & 0xff;
  out[1] = bytes.length & 0xff;
  out.set(bytes, 2);
  return out;
}

function encodeRemainingLength(len: number): number[] {
  const out: number[] = [];
  let x = len;
  do {
    let digit = x % 128;
    x = Math.floor(x / 128);
    if (x > 0) digit |= 0x80;
    out.push(digit);
  } while (x > 0);
  return out;
}

function buildPacket(headerByte: number, bodyParts: Uint8Array[]): Uint8Array {
  let bodyLen = 0;
  for (const p of bodyParts) bodyLen += p.length;
  const rem = encodeRemainingLength(bodyLen);
  const out = new Uint8Array(1 + rem.length + bodyLen);
  out[0] = headerByte;
  let offset = 1;
  for (const b of rem) out[offset++] = b;
  for (const p of bodyParts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

export function encodeConnectPacket(
  clientId: string,
  keepAliveSec: number,
  willTopic?: string,
  willPayload?: string
): Uint8Array {
  const protoName = encodeUtf8String('MQTT');
  const protoLevel = new Uint8Array([4]); // MQTT 3.1.1
  let flags = 0x02; // Clean Session
  const payloadParts: Uint8Array[] = [encodeUtf8String(clientId)];
  if (willTopic && willPayload !== undefined) {
    flags |= 0x04; // Will Flag (QoS 0, retain 0)
    payloadParts.push(encodeUtf8String(willTopic));
    payloadParts.push(encodeUtf8String(willPayload));
  }
  const connectFlags = new Uint8Array([flags]);
  const keepAlive = new Uint8Array([(keepAliveSec >> 8) & 0xff, keepAliveSec & 0xff]);
  return buildPacket(0x10, [protoName, protoLevel, connectFlags, keepAlive, ...payloadParts]);
}

export function encodeSubscribePacket(packetId: number, topics: string[]): Uint8Array {
  const idBytes = new Uint8Array([(packetId >> 8) & 0xff, packetId & 0xff]);
  const parts: Uint8Array[] = [idBytes];
  for (const t of topics) {
    parts.push(encodeUtf8String(t));
    parts.push(new Uint8Array([0])); // QoS 0
  }
  return buildPacket(0x82, parts);
}

export function encodePublishPacket(topic: string, payload: string): Uint8Array {
  return buildPacket(0x30, [encodeUtf8String(topic), textEnc.encode(payload)]);
}

/**
 * Parses concatenated MQTT frames from a byte buffer.
 * Returns decoded PUBLISH messages, whether CONNACK succeeded, and leftover bytes.
 */
export function parseMqttFrames(buffer: Uint8Array): {
  connAckCode: number | null;
  publishes: { topic: string; payload: string }[];
  rest: Uint8Array;
} {
  let offset = 0;
  let connAckCode: number | null = null;
  const publishes: { topic: string; payload: string }[] = [];

  while (offset + 2 <= buffer.length) {
    const header = buffer[offset];
    const pktType = header >> 4;
    const qos = (header >> 1) & 0x03;

    // Decode variable-byte Remaining Length
    let mult = 1;
    let remLen = 0;
    let idx = offset + 1;
    let complete = false;
    while (idx < buffer.length) {
      const digit = buffer[idx++];
      remLen += (digit & 0x7f) * mult;
      if ((digit & 0x80) === 0) {
        complete = true;
        break;
      }
      mult *= 128;
      if (mult > 128 * 128 * 128) break;
    }
    if (!complete || idx + remLen > buffer.length) break;

    const bodyStart = idx;
    const bodyEnd = idx + remLen;

    if (pktType === 2 && remLen >= 2) {
      connAckCode = buffer[bodyStart + 1];
    } else if (pktType === 3 && remLen >= 2) {
      const tLen = (buffer[bodyStart] << 8) | buffer[bodyStart + 1];
      const tEnd = bodyStart + 2 + tLen;
      if (tEnd <= bodyEnd) {
        const topic = textDec.decode(buffer.subarray(bodyStart + 2, tEnd));
        let pStart = tEnd;
        if (qos > 0) pStart += 2; // skip packet identifier if broker ever sent QoS > 0
        if (pStart <= bodyEnd) {
          const payload = textDec.decode(buffer.subarray(pStart, bodyEnd));
          publishes.push({ topic, payload });
        }
      }
    }

    offset = bodyEnd;
  }

  return {
    connAckCode,
    publishes,
    rest: offset < buffer.length ? buffer.slice(offset) : new Uint8Array(0),
  };
}

export class MqttWsRelay {
  private readonly opts: MqttWsOptions;
  private ws: WebSocket | null = null;
  private rxBuf: Uint8Array = new Uint8Array(0);
  private pingTimer: number | null = null;
  private connectTimer: number | null = null;
  private nextPacketId = 1;
  private brokerIndex = 0;
  private connected = false;
  private closed = false;
  private pendingSubs: string[] = [];

  constructor(opts: MqttWsOptions) {
    this.opts = opts;
    this.openBroker(0);
  }

  private openBroker(idx: number): void {
    if (this.closed) return;
    if (idx >= this.opts.urls.length) {
      this.closed = true;
      this.opts.onClose('All relay brokers unreachable.');
      return;
    }
    this.brokerIndex = idx;
    const url = this.opts.urls[idx];
    this.rxBuf = new Uint8Array(0);
    this.connected = false;

    let ws: WebSocket;
    try {
      ws = new WebSocket(url, 'mqtt');
    } catch (err) {
      this.opts.onError?.(String(err));
      this.openBroker(idx + 1);
      return;
    }
    ws.binaryType = 'arraybuffer';
    this.ws = ws;

    const timeoutMs = this.opts.connectTimeoutMs ?? 5500;
    this.clearTimers();
    this.connectTimer = window.setTimeout(() => {
      if (!this.connected && !this.closed && this.ws === ws) {
        try {
          ws.close();
        } catch {
          // ignore
        }
        this.openBroker(idx + 1);
      }
    }, timeoutMs);

    ws.onopen = () => {
      if (this.closed || this.ws !== ws) return;
      const keepAlive = this.opts.keepAliveSec ?? 25;
      ws.send(
        encodeConnectPacket(this.opts.clientId, keepAlive, this.opts.willTopic, this.opts.willPayload)
      );
    };

    ws.onmessage = (ev) => {
      if (this.closed || this.ws !== ws) return;
      const chunk = new Uint8Array(ev.data as ArrayBuffer);
      const merged = new Uint8Array(this.rxBuf.length + chunk.length);
      merged.set(this.rxBuf, 0);
      merged.set(chunk, this.rxBuf.length);

      const parsed = parseMqttFrames(merged);
      this.rxBuf = parsed.rest;

      if (parsed.connAckCode !== null && !this.connected) {
        if (parsed.connAckCode === 0) {
          this.connected = true;
          this.clearConnectTimer();
          this.startPingLoop(ws);
          if (this.pendingSubs.length > 0) {
            ws.send(encodeSubscribePacket(this.nextPacketId++, this.pendingSubs));
            this.pendingSubs = [];
          }
          this.opts.onOpen(url);
        } else {
          this.opts.onError?.(`Relay rejected connection (code ${parsed.connAckCode})`);
          ws.close();
        }
      }

      for (const pub of parsed.publishes) {
        this.opts.onMessage(pub.topic, pub.payload);
      }
    };

    ws.onerror = () => {
      // onclose handles fallback cleanly
    };

    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.clearTimers();
      if (this.closed) return;
      if (!this.connected) {
        // Try next backup broker immediately during initial connect
        this.openBroker(this.brokerIndex + 1);
      } else {
        this.connected = false;
        this.closed = true;
        this.opts.onClose('Relay connection lost.');
      }
    };
  }

  private startPingLoop(ws: WebSocket): void {
    const intervalMs = Math.max(10000, ((this.opts.keepAliveSec ?? 25) - 5) * 1000);
    this.pingTimer = window.setInterval(() => {
      if (!this.closed && this.connected && this.ws === ws && ws.readyState === WebSocket.OPEN) {
        ws.send(new Uint8Array([0xc0, 0x00])); // PINGREQ
      }
    }, intervalMs);
  }

  private clearConnectTimer(): void {
    if (this.connectTimer !== null) {
      window.clearTimeout(this.connectTimer);
      this.connectTimer = null;
    }
  }

  private clearTimers(): void {
    this.clearConnectTimer();
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  public isOpen(): boolean {
    return this.connected && !this.closed && this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  public subscribe(topics: string[]): void {
    if (topics.length === 0 || this.closed) return;
    if (this.isOpen() && this.ws) {
      this.ws.send(encodeSubscribePacket(this.nextPacketId++, topics));
    } else {
      this.pendingSubs.push(...topics);
    }
  }

  public publish(topic: string, payload: string): boolean {
    if (!this.isOpen() || !this.ws) return false;
    try {
      this.ws.send(encodePublishPacket(topic, payload));
      return true;
    } catch {
      return false;
    }
  }

  public close(): void {
    if (this.closed) return;
    this.closed = true;
    this.clearTimers();
    const ws = this.ws;
    this.ws = null;
    this.connected = false;
    if (ws) {
      try {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(new Uint8Array([0xe0, 0x00])); // DISCONNECT
        }
        ws.close();
      } catch {
        // ignore
      }
    }
  }
}
