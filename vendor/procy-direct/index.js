// src/errors.ts
var DirectError = class extends Error {
  constructor(code, message, retryAfter, detail) {
    super(message ?? code);
    this.code = code;
    this.retryAfter = retryAfter;
    this.detail = detail;
    this.name = "DirectError";
  }
  code;
  retryAfter;
  detail;
};

// src/relay.ts
var TEXT = 1;
var BINARY = 2;
var CLOSE = 3;
var HEAD = 5;
var enc = new TextEncoder();
var dec = new TextDecoder();
async function relayKey() {
  const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"]);
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  return { pair, raw, fingerprint: hex(await sha256(raw)) };
}
async function sha256(b) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", b));
}
function hex(b) {
  return Array.from(b, (x) => x.toString(16).padStart(2, "0").toUpperCase()).join(":");
}
function concat(...all) {
  const out = new Uint8Array(all.reduce((n, b) => n + b.length, 0));
  let off = 0;
  for (const b of all) {
    out.set(b, off);
    off += b.length;
  }
  return out;
}
function toBase64(b) {
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fromBase64(s) {
  return Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
}
var SPKI = Uint8Array.of(
  48,
  89,
  48,
  19,
  6,
  7,
  42,
  134,
  72,
  206,
  61,
  2,
  1,
  6,
  8,
  42,
  134,
  72,
  206,
  61,
  3,
  1,
  7,
  3,
  66,
  0,
  4
);
function certKey(cert) {
  for (let i = 0; i + SPKI.length + 64 <= cert.length; i++) {
    if (SPKI.every((b, n) => cert[i + n] === b)) return cert.slice(i, i + SPKI.length + 64);
  }
  throw new DirectError("bad_request", "the device has another kind of key");
}
function nonce(n) {
  const b = new Uint8Array(12);
  new DataView(b.buffer).setBigUint64(4, BigInt(n));
  return b;
}
var Relay = class {
  constructor(ws, closed) {
    this.ws = ws;
    this.closed = closed;
    ws.binaryType = "arraybuffer";
  }
  ws;
  closed;
  open = false;
  over = false;
  wires = /* @__PURE__ */ new Map();
  next = 1;
  sealing;
  opening;
  outN = 0;
  inN = 0;
  out = Promise.resolve();
  in = Promise.resolve();
  sent = 0;
  received = 0;
  opened;
  failed;
  get streams() {
    return this.wires.size;
  }
  /** Connects to the device with this fingerprint; '' takes any, for a test that Procy itself introduces. */
  async connect(key, token, device, timeout) {
    const ws = this.ws;
    const ready = new Promise((res, rej) => {
      this.opened = res;
      this.failed = rej;
    });
    ready.catch(() => {
    });
    const timer = setTimeout(() => this.end(new DirectError("signaling", "no answer in time")), timeout);
    ws.onclose = () => this.end(new DirectError(this.open ? "lost" : "signaling", "the connection through the server broke"));
    try {
      const first = new Promise((res) => {
        ws.onmessage = (e) => res(e.data);
      });
      const begin = () => ws.send(JSON.stringify({ token, key: toBase64(key.raw) }));
      if (ws.readyState === WebSocket.OPEN) begin();
      else ws.onopen = begin;
      const a = JSON.parse(await Promise.race([first, ready.then(() => "{}")]));
      if (!a.cert || !a.key || !a.sig) throw new DirectError(a.code ?? "signaling", a.message);
      const early = [];
      ws.onmessage = (e) => early.push(e.data);
      const cert = fromBase64(a.cert), theirs = fromBase64(a.key);
      if (device && hex(await sha256(cert)) !== device) throw new DirectError("wrong_device", "the answer is from another device");
      const transcript = await sha256(concat(enc.encode("procy-direct-relay/1\n"), key.raw, theirs, await sha256(enc.encode(token)), await sha256(cert)));
      const signer = await crypto.subtle.importKey("spki", certKey(cert), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
      if (!await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, signer, fromBase64(a.sig), transcript)) {
        throw new DirectError("wrong_device", "the answer isn\u2019t signed by the device");
      }
      const pub = await crypto.subtle.importKey("raw", theirs, { name: "ECDH", namedCurve: "P-256" }, false, []);
      const shared = await crypto.subtle.importKey("raw", await crypto.subtle.deriveBits({ name: "ECDH", public: pub }, key.pair.privateKey, 256), "HKDF", false, ["deriveKey"]);
      const derive = (info, use) => crypto.subtle.deriveKey(
        { name: "HKDF", hash: "SHA-256", salt: transcript, info: enc.encode(info) },
        shared,
        { name: "AES-GCM", length: 256 },
        false,
        [use]
      );
      this.sealing = await derive("to device", "encrypt");
      this.opening = await derive("to browser", "decrypt");
      ws.onmessage = (e) => this.got(e.data);
      for (const b of early) this.got(b);
      this.send(0, TEXT, enc.encode("{}"));
      await ready;
    } catch (e) {
      this.end(e instanceof DirectError ? e : new DirectError("signaling", String(e)));
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }
  wire() {
    const id = this.next++;
    const w = {
      send: (m) => this.send(id, typeof m === "string" ? TEXT : BINARY, typeof m === "string" ? enc.encode(m) : new Uint8Array(m)),
      close: () => {
        if (this.wires.delete(id)) this.send(id, CLOSE, new Uint8Array());
      },
      onmessage: () => {
      },
      onclose: () => {
      }
    };
    this.wires.set(id, w);
    return w;
  }
  close(code) {
    this.end(new DirectError(code ?? "cancelled"), code);
  }
  async stats() {
    return { open: this.open, streams: this.streams, way: "relay", path: "relay", sent: this.sent, received: this.received };
  }
  send(stream, kind, data) {
    if (this.over) return;
    const plain = new Uint8Array(HEAD + data.length);
    new DataView(plain.buffer).setUint32(0, stream);
    plain[4] = kind;
    plain.set(data, HEAD);
    const sealed = crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce(this.outN++) }, this.sealing, plain);
    this.out = this.out.then(() => sealed).then((b) => {
      this.sent += b.byteLength;
      if (!this.over) this.ws.send(b);
    }).catch(() => this.end(new DirectError("lost")));
  }
  got(b) {
    this.received += b.byteLength;
    const plain = crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce(this.inN++) }, this.opening, b);
    plain.catch(() => {
    });
    this.in = this.in.then(() => plain).then((p) => this.take(p)).catch(() => this.end(new DirectError("lost")));
  }
  take(p) {
    if (this.over) return;
    const v = new DataView(p), id = v.getUint32(0), kind = v.getUint8(4);
    const text = kind === TEXT ? dec.decode(new Uint8Array(p, HEAD)) : "";
    if (id === 0) {
      const m = JSON.parse(text || "{}");
      if (m.hello === 1) {
        this.open = true;
        this.opened();
      }
      if (m.error) this.end(new DirectError(m.error), m.error);
      return;
    }
    const w = this.wires.get(id);
    if (kind === CLOSE) {
      this.wires.delete(id);
      w?.onclose();
    } else w?.onmessage(kind === TEXT ? text : p.slice(HEAD));
  }
  end(e, code = e.code) {
    if (this.over) return;
    this.over = true;
    this.open = false;
    this.failed(e);
    this.ws.onclose = null;
    this.ws.close();
    for (const w of this.wires.values()) w.onclose();
    this.wires.clear();
    this.closed(code);
  }
};

// src/stream.ts
var WINDOW = 1 << 20;
var CHUNK = 32 << 10;
var DirectStream = class {
  /** @internal */
  constructor(wire, window = WINDOW) {
    this.wire = wire;
    this.window = window;
    this.closed = new Promise((res, rej) => {
      this.resolve = res;
      this.reject = rej;
    });
    this.closed.catch(() => {
    });
    wire.onmessage = (m) => this.got(m);
    wire.onclose = () => this.fail(new DirectError("lost"));
    this.readable = new ReadableStream({
      pull: async (c) => {
        while (!this.chunks.length && !this.inEnd && !this.error) await new Promise((r) => {
          this.wakeRead = r;
        });
        const buf = this.chunks.shift();
        if (buf) {
          this.taken += buf.byteLength;
          if (this.taken >= this.window / 4 && !this.inEnd) {
            this.say({ more: this.taken });
            this.taken = 0;
          }
          c.enqueue(new Uint8Array(buf));
        } else if (this.error) c.error(this.error);
        else c.close();
      },
      cancel: () => this.abort()
    }, { highWaterMark: 0 });
    this.writable = new WritableStream({
      start: (c) => {
        this.failWrite = (e) => c.error(e);
      },
      write: async (b) => {
        const all = ArrayBuffer.isView(b) ? new Uint8Array(b.buffer, b.byteOffset, b.byteLength) : new Uint8Array(b);
        for (let off = 0; off < all.length; ) {
          while (this.credit <= 0 && !this.error) await new Promise((r) => {
            this.wakeWrite = r;
          });
          if (this.error) throw this.error;
          const n = Math.min(CHUNK, all.length - off, this.credit);
          this.credit -= n;
          this.wire.send(all.slice(off, off + n).buffer);
          off += n;
        }
      },
      close: () => {
        this.outEnd = true;
        this.say({ end: true });
        this.finish();
      },
      abort: () => this.abort()
    });
    this.say({ more: window });
  }
  wire;
  window;
  /** Not reading it stops the program from sending more. */
  readable;
  /** A write is done when the device had room for it. */
  writable;
  /** Resolves when both directions ended, and rejects with a DirectError when the stream broke. */
  closed;
  credit = 0;
  taken = 0;
  chunks = [];
  inEnd = false;
  outEnd = false;
  error;
  wakeRead;
  wakeWrite;
  failWrite;
  resolve;
  reject;
  over = false;
  /** Breaks the stream off. */
  abort() {
    if (this.over) return;
    this.say({ error: "cancelled" });
    this.fail(new DirectError("cancelled"));
  }
  say(m) {
    if (!this.over) this.wire.send(JSON.stringify(m));
  }
  got(m) {
    if (typeof m !== "string") {
      this.chunks.push(m);
      return this.wakeRead?.();
    }
    const msg = JSON.parse(m);
    if (msg.more) {
      this.credit += msg.more;
      this.wakeWrite?.();
    }
    if (msg.end) {
      this.inEnd = true;
      this.wakeRead?.();
      this.finish();
    }
    if (msg.error) this.fail(new DirectError(msg.error));
  }
  finish() {
    if (this.over || !this.inEnd || !this.outEnd) return;
    this.over = true;
    this.wire.close();
    this.resolve();
  }
  fail(e) {
    if (this.over) return;
    this.over = true;
    this.error = e;
    if (!this.inEnd) this.chunks = [];
    this.failWrite(e);
    this.wakeRead?.();
    this.wakeWrite?.();
    this.wire.close();
    this.reject(e);
  }
};
function channelWire(dc) {
  let early = dc.readyState === "connecting" ? [] : void 0;
  const w = {
    send: (m) => {
      if (early) early.push(m);
      else if (dc.readyState === "open") dc.send(m);
    },
    close: () => dc.close(),
    // what was sent before still goes
    onmessage: () => {
    },
    onclose: () => {
    }
  };
  dc.onopen = () => {
    const all = early ?? [];
    early = void 0;
    for (const m of all) dc.send(m);
  };
  dc.onmessage = (e) => w.onmessage(e.data);
  dc.onclose = () => w.onclose();
  return w;
}
function join(wire, port) {
  let over = false;
  const close = () => {
    if (!over) {
      over = true;
      wire.close();
    }
  };
  wire.onmessage = (m) => port.postMessage(m, typeof m === "string" ? [] : [m]);
  wire.onclose = () => {
    if (!over) {
      over = true;
      port.postMessage(null);
      port.close();
    }
  };
  port.onmessage = (e) => {
    if (e.data === null) {
      close();
      port.close();
    } else wire.send(e.data);
  };
  port.addEventListener("close", close);
}
function portStream(port, o = {}) {
  const w = {
    send: (m) => port.postMessage(m, typeof m === "string" ? [] : [m]),
    close: () => {
      port.postMessage(null);
      port.close();
    },
    onmessage: () => {
    },
    onclose: () => {
    }
  };
  port.onmessage = (e) => {
    if (e.data === null) w.onclose();
    else w.onmessage(e.data);
  };
  return new DirectStream(w, o.window);
}

// src/index.ts
var RELAY_AFTER = ["no_direct_connection", "unsupported", "relay_only"];
var DirectClient = class extends EventTarget {
  constructor(o) {
    super();
    this.o = o;
  }
  o;
  state = "new";
  /** Why it closed. */
  error;
  /** How it is connected. */
  way;
  /** With way 'relay': why it isn't direct. */
  directError;
  links = [];
  testing = false;
  allowed;
  gather = 2e3;
  /** How many of the connections are open now. */
  get openConnections() {
    return this.links.filter((l) => l.open).length;
  }
  /** Resolves when the first connection is there; others follow. Fails with a DirectError, and the client is closed. */
  async connect() {
    if (this.state !== "new") throw new Error("connect() works once");
    this.state = "connecting";
    try {
      if (this.o.path === "relay") await this.dialRelay();
      else {
        await this.dial().then(() => {
          this.way = "direct";
        }, (e) => {
          if (!(e instanceof DirectError) || !RELAY_AFTER.includes(e.code) || !this.mayRelay() || this.state !== "connecting") throw e;
          this.directError = e;
          for (const l of this.links) l.close();
          return this.dialRelay();
        });
      }
      if (this.state !== "connecting") throw this.error;
      this.state = "connected";
    } catch (e) {
      this.shut(e instanceof DirectError ? e : new DirectError("signaling", e instanceof Error ? e.message : String(e)));
      throw this.error;
    }
  }
  /**
   * Finds out whether a connection can be made, with a token as connect() needs, and closes it. It opens no stream, so the
   * program on the device isn't asked anything. It never fails: the result says why. The client is closed then.
   */
  async test() {
    const start = performance.now();
    this.o = { ...this.o, connections: 1 };
    this.testing = true;
    this.gather = 5e3;
    try {
      await this.connect();
      const { way, rtt } = (await this.stats())[0] ?? {};
      const d = this.directError;
      return { ok: true, way, rtt, reason: d?.code, detail: d?.detail, message: d?.message, ms: Math.round(performance.now() - start) };
    } catch (e) {
      const { code, detail, message } = e instanceof DirectError ? e : new DirectError("signaling", String(e));
      return { ok: false, reason: code, detail, message, ms: Math.round(performance.now() - start) };
    } finally {
      this.close();
    }
  }
  /**
   * As test(), and measures the speed for some seconds each way, if the other end is there to measure it: that is so when
   * Procy introduced the test, as its website does. What goes through Procy's server counts as its traffic.
   */
  async measure({ seconds = 3, limit = Infinity } = {}) {
    const start = performance.now();
    this.testing = true;
    this.gather = 5e3;
    try {
      await this.connect();
      if (this.way === "direct") await sleep(500);
      const { way, rtt } = (await this.stats())[0] ?? {};
      const ms = Math.round(performance.now() - start), n = Math.max(1, this.openConnections);
      const down = await speed(n, seconds, limit, async (i, add) => {
        const s = this.open({ connection: i, window: 4 << 20 }), w = s.writable.getWriter(), r = s.readable.getReader();
        await w.write(new TextEncoder().encode("down\n"));
        for (; ; ) {
          const { value, done } = await r.read();
          if (done || !add(value.length)) break;
        }
        await r.cancel().catch(() => {
        });
      });
      const block = crypto.getRandomValues(new Uint8Array(64 << 10));
      const up = await speed(n, seconds, limit, async (i, add) => {
        const s = this.open({ connection: i }), w = s.writable.getWriter();
        await w.write(new TextEncoder().encode("up\n"));
        do
          await w.write(block);
        while (add(block.length));
        await w.close();
        await new Response(s.readable).text();
      });
      return { ok: true, way, rtt, ms, down, up };
    } catch (e) {
      const { code, detail, message } = e instanceof DirectError ? e : new DirectError("signaling", String(e));
      return { ok: false, reason: code, detail, message, ms: Math.round(performance.now() - start) };
    } finally {
      this.close();
    }
  }
  /** Opens a stream to the program on the device. */
  open(o = {}) {
    return new DirectStream(this.channel(o.connection), o.window);
  }
  /** Opens a stream for a worker, which has the other end of the port's channel and calls portStream() with it. */
  openTo(port, o = {}) {
    join(this.channel(o.connection), port);
  }
  /** Each connection in numbers. */
  stats() {
    return Promise.all(this.links.map((l) => l.stats()));
  }
  close() {
    this.shut(new DirectError("cancelled"));
  }
  channel(n) {
    if (this.state !== "connected") throw this.error ?? new Error("not connected yet");
    const able = this.links.filter((l2, i) => l2.open && (n === void 0 || n === i || this.way === "relay"));
    const l = able.sort((a, b) => a.streams - b.streams)[0];
    if (!l) throw new DirectError("lost");
    return l.wire();
  }
  shut(e) {
    if (this.state === "closed") return;
    this.state = "closed";
    this.error = e;
    for (const l of this.links) l.close();
    this.dispatchEvent(new Event("close"));
  }
  /** Whether the page and, as far as known, the token allow the way through the server. */
  mayRelay() {
    return this.o.path !== "direct" && (this.testing || this.allowed === void 0 || this.allowed !== "direct");
  }
  async dialRelay() {
    const key = await relayKey();
    const auth = await this.o.authorize({ fingerprint: key.fingerprint, way: "relay" });
    if (!auth.device && !this.testing) throw new DirectError("bad_request", "the device\u2019s fingerprint is missing");
    const ws = this.o.socket?.(auth) ?? new WebSocket(auth.url.replace(/\/connect$/, "/relay").replace(/^http/, "ws"));
    const r = new Relay(ws, (code) => {
      if (this.state === "connected") this.shut(new DirectError(code ?? "lost"));
    });
    this.links = [r];
    await r.connect(key, auth.token, normal(auth.device), 2e4);
    this.way = "relay";
  }
  async dial() {
    if (typeof RTCPeerConnection === "undefined") throw new DirectError("unsupported", "this browser has no WebRTC");
    const cert = await RTCPeerConnection.generateCertificate({ name: "ECDSA", namedCurve: "P-256" });
    const cfg = { certificates: [cert], iceServers: this.o.stun?.length ? [{ urls: this.o.stun }] : [] };
    let why;
    const n = Math.min(8, Math.max(1, this.o.connections ?? 4));
    const changed = () => {
      if (this.state === "connected") this.dispatchEvent(new Event("connections"));
    };
    const links = Array.from({ length: n }, () => new Link(cfg, changed, (code) => {
      why ??= code;
      if (this.state !== "connected") return;
      if (this.openConnections) changed();
      else this.shut(new DirectError(why ?? "lost"));
    }));
    this.links = links;
    const offers = await Promise.all(links.map((l) => l.offer(this.gather)));
    const auth = await this.o.authorize({ fingerprint: fingerprint(offers[0]), way: "direct" });
    this.allowed = claimedPath(auth.token);
    const { answers, unlikely } = this.o.signal ? { answers: await this.o.signal(auth, offers), unlikely: false } : await post(auth, offers);
    if (answers?.length !== offers.length) throw new DirectError("signaling", "not an answer for each offer");
    for (const a of answers) {
      if ((auth.device || !this.testing) && fingerprint(a) !== normal(auth.device)) throw new DirectError("wrong_device", "the answer is from another device");
    }
    await Promise.all(links.map((l, i) => l.answer(answers[i])));
    const short = unlikely && this.mayRelay() && this.o.timeout === void 0;
    const stop = () => {
      for (const l of links) if (!l.open) l.close();
    };
    setTimeout(stop, this.o.timeout ?? (this.mayRelay() && !short ? 4e3 : 1e4));
    const up = Promise.any(links.map(async (l) => await l.opened || Promise.reject(new Error()))).catch(() => false);
    const any = await (short ? Promise.race([up, sleep(1e3).then(() => false)]) : up);
    if (!any && short) {
      this.links = [];
      for (const l of links) void l.opened.then((ok) => {
        if (ok) setTimeout(() => l.close(), 1e3);
      });
    }
    if (any) return;
    if (why) throw new DirectError(why);
    const detail = this.o.stun?.length ? blocked(links[0].outside, hasPublic(answers[0])) : "no_path";
    throw new DirectError("no_direct_connection", `no direct connection (${detail})`, void 0, detail);
  }
};
var Link = class {
  constructor(cfg, opened, closed) {
    this.closed = closed;
    this.pc = new RTCPeerConnection(cfg);
    this.opened = new Promise((r) => {
      this.setOpened = r;
    });
    const control = this.pc.createDataChannel("procy-control");
    control.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.hello === 1) {
        this.open = true;
        this.setOpened(true);
        opened();
      }
      if (m.error || m.hello && m.hello !== 1) this.close(m.error ?? "bad_request");
    };
    control.onclose = () => this.close();
    this.pc.onconnectionstatechange = () => {
      const s = this.pc.connectionState;
      clearTimeout(this.timer);
      if (s === "failed" || s === "closed") this.close();
      else if (s === "disconnected") this.timer = setTimeout(() => this.close(), 5e3);
    };
  }
  closed;
  open = false;
  channels = /* @__PURE__ */ new Set();
  opened;
  pc;
  setOpened;
  over = false;
  timer;
  forwarded = /* @__PURE__ */ new Set();
  last = {};
  /** Whether the outside address is known: a STUN server answered, or none was needed. */
  outside = false;
  get streams() {
    return this.channels.size;
  }
  /** The offer with every address in it. It waits for the STUN servers `wait` ms at most. */
  async offer(wait) {
    let failed = false;
    this.pc.onicecandidateerror = () => {
      failed = true;
    };
    this.pc.onicecandidate = (e) => {
      if (e.candidate?.type === "srflx") this.outside = true;
    };
    const gathered = new Promise((r) => {
      this.pc.onicegatheringstatechange = () => {
        if (this.pc.iceGatheringState !== "complete") return;
        if (!failed) this.outside = true;
        r();
      };
      setTimeout(r, wait);
    });
    await this.pc.setLocalDescription();
    await gathered;
    return this.pc.localDescription.sdp;
  }
  async answer(sdp) {
    for (const m of sdp.matchAll(/^a=candidate:forwarded \d+ \S+ \d+ (\S+) (\d+) /gm)) this.forwarded.add(`${m[1]} ${m[2]}`);
    if (!this.over) await this.pc.setRemoteDescription({ type: "answer", sdp });
  }
  wire() {
    const dc = this.pc.createDataChannel("procy-stream");
    dc.binaryType = "arraybuffer";
    this.channels.add(dc);
    dc.addEventListener("close", () => this.channels.delete(dc));
    return channelWire(dc);
  }
  close(code) {
    if (this.over) return;
    this.over = true;
    this.open = false;
    clearTimeout(this.timer);
    this.setOpened(false);
    this.pc.close();
    for (const dc of [...this.channels]) dc.dispatchEvent(new Event("close"));
    this.closed(code);
  }
  async stats() {
    if (!this.over) {
      const s = await this.pc.getStats();
      for (const p of s.values()) {
        if (p.type === "candidate-pair" && p.nominated && p.state === "succeeded") {
          const from = s.get(p.localCandidateId), to = s.get(p.remoteCandidateId);
          this.last = {
            way: this.forwarded.has(`${to?.address} ${to?.port}`) ? "forwarded" : to?.address?.includes(":") ? "ipv6" : from?.candidateType === "host" && to?.candidateType === "host" ? "local" : "stun",
            rtt: p.currentRoundTripTime,
            received: p.bytesReceived,
            sent: p.bytesSent,
            path: `${from?.candidateType}/${to?.candidateType}`
          };
        }
      }
    }
    return { ...this.last, open: this.open, streams: this.streams };
  }
};
var sleep = (ms) => new Promise((r) => {
  setTimeout(r, ms);
});
async function speed(n, seconds, limit, one) {
  const start = performance.now();
  let bytes = 0;
  await Promise.all(Array.from({ length: n }, (_, i) => one(i, (b) => {
    bytes += b;
    return performance.now() - start < seconds * 1e3 && bytes < limit;
  })));
  return bytes / (performance.now() - start) * 1e3;
}
function blocked(browser, device) {
  return browser ? device ? "no_path" : "device_udp" : device ? "browser_udp" : "both_udp";
}
function hasPublic(sdp) {
  return Array.from(sdp.matchAll(/^a=candidate:\S+ \d+ \S+ \d+ (\S+) \d+ typ (\S+)/gm)).some(([, ip, typ]) => typ === "srflx" || !/^(10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|f[cd]|fe[89ab]|::1$)/i.test(ip));
}
function claimedPath(token) {
  try {
    const c = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return c.path || "direct";
  } catch {
    return void 0;
  }
}
function normal(fp) {
  return fp.trim().replace(/^sha-256\s+/i, "").toUpperCase();
}
function fingerprint(sdp) {
  const all = new Set(Array.from(sdp.matchAll(/^a=fingerprint:(.+)$/gim), (m) => normal(m[1])));
  const [fp] = all;
  if (all.size !== 1 || !/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(fp ?? "")) throw new DirectError("bad_request", "not one SHA-256 key in the description");
  return fp;
}
async function post(a, offers) {
  const r = await fetch(a.url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: a.token, offers }),
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(2e4)
  });
  const body = await r.json().catch(() => ({}));
  if (r.status === 429) {
    throw new DirectError("rate_limited", "too many attempts", Number(r.headers.get("Retry-After")) || 60);
  }
  if (!r.ok || !body.answers) throw new DirectError(body.code ?? "signaling", body.message ?? `status ${r.status}`);
  return { answers: body.answers, unlikely: body.unlikely };
}
export {
  DirectClient,
  DirectError,
  DirectStream,
  portStream
};
