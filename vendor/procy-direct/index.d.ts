import { DirectError, type Code, type Detail } from './errors';
import { DirectStream } from './stream';
export { DirectError, type Code, type Detail } from './errors';
export { DirectStream, portStream } from './stream';
/**
 * How a connection may go: directly or not at all; directly, or through Procy's server when that doesn't work; or through the
 * server. Through the server, the data is encrypted between the browser and the device as well.
 */
export type Path = 'direct' | 'direct_first' | 'relay';
/** What the application's server says about a connection. */
export interface Authorization {
    /** The address that takes the browser's offers to the device, such as https://procy.sh/api/v1/direct/connect. */
    url: string;
    /**
     * Signed by the application's server, for one device and for the browser's key only. Its claim "path" is the Path that the
     * application allows; without it, "direct".
     */
    token: string;
    /** The fingerprint of the device's key, "AB:…", learned from the device and not from the server at `url`. */
    device: string;
}
export interface Options {
    /**
     * Asks the application's server for a connection, for the browser's key with this fingerprint. It is asked again, for
     * another key, before a connection through Procy's server; way says which of the two it is for.
     */
    authorize(o: {
        fingerprint: string;
        way: 'direct' | 'relay';
    }): Promise<Authorization>;
    /** Narrows what the token allows: 'direct' never goes through Procy's server. By default the token decides. */
    path?: Path;
    /** STUN servers, "stun:host:port". Without any, only devices in the same network are reached. */
    stun?: string[];
    /** How many WebRTC connections, 1 to 8. More are faster over long distances. 4 by default. */
    connections?: number;
    /**
     * The longest that connecting directly may take once there is an answer, in ms. By default 10000, and 4000 when the
     * connection may go through Procy's server then.
     */
    timeout?: number;
    /** Takes the offers to the device, instead of a POST to Authorization.url. */
    signal?(a: Authorization, offers: string[]): Promise<string[]>;
    /** Opens the WebSocket for a connection through Procy's server, instead of the address next to Authorization.url. */
    socket?(a: Authorization): WebSocket;
}
export interface OpenOptions {
    /** How much may be on its way or waiting to be read, in bytes. 1 MiB by default, 16 MiB at most. */
    window?: number;
    /** The number of the connection to use, from 0. By default the one with the fewest open streams. */
    connection?: number;
}
export interface ConnectionStats {
    open: boolean;
    /** Open streams. */
    streams: number;
    /** Seconds to the device and back. */
    rtt?: number;
    /** Bytes on the wire, with what the connection itself needs. */
    received?: number;
    sent?: number;
    /**
     * The way that is used: in the same network, "local"; over IPv6; through the UDP port that the site forwards; or through
     * the outside addresses that STUN found. "relay": not directly, but through Procy's server.
     */
    way?: 'local' | 'ipv6' | 'forwarded' | 'stun' | 'relay';
    /** How the two reach each other: the kinds of the browser's and the device's address, "srflx/prflx". */
    path?: string;
}
/** Whether a connection can be made, and how. As JSON it can be kept or sent. */
export interface TestResult {
    ok: boolean;
    /** Why not; with way "relay", why not directly. */
    reason?: Code;
    detail?: Detail;
    /** The reason in English, for logs. */
    message?: string;
    /** As in ConnectionStats, of the connection that was made. */
    way?: ConnectionStats['way'];
    rtt?: number;
    /** How long it took, in ms. */
    ms: number;
}
/** A test with the speed, in bytes per second from the device (down) and to it (up). */
export interface SpeedResult extends TestResult {
    down?: number;
    up?: number;
}
/**
 * A connection to one local port of a device, direct if it can be. Events: "connections" when another one opened or one
 * of several broke, "close" at the end
 * (then `error` says why). A closed client stays closed: make a new one to connect again.
 */
export declare class DirectClient extends EventTarget {
    private o;
    state: 'new' | 'connecting' | 'connected' | 'closed';
    /** Why it closed. */
    error?: DirectError;
    /** How it is connected. */
    way?: 'direct' | 'relay';
    /** With way 'relay': why it isn't direct. */
    directError?: DirectError;
    private links;
    private testing;
    private allowed?;
    private gather;
    /** How many of the connections are open now. */
    get openConnections(): number;
    constructor(o: Options);
    /** Resolves when the first connection is there; others follow. Fails with a DirectError, and the client is closed. */
    connect(): Promise<void>;
    /**
     * Finds out whether a connection can be made, with a token as connect() needs, and closes it. It opens no stream, so the
     * program on the device isn't asked anything. It never fails: the result says why. The client is closed then.
     */
    test(): Promise<TestResult>;
    /**
     * As test(), and measures the speed for some seconds each way, if the other end is there to measure it: that is so when
     * Procy introduced the test, as its website does. What goes through Procy's server counts as its traffic.
     */
    measure({ seconds, limit }?: {
        seconds?: number; /** bytes, each way */
        limit?: number;
    }): Promise<SpeedResult>;
    /** Opens a stream to the program on the device. */
    open(o?: OpenOptions): DirectStream;
    /** Opens a stream for a worker, which has the other end of the port's channel and calls portStream() with it. */
    openTo(port: MessagePort, o?: Pick<OpenOptions, 'connection'>): void;
    /** Each connection in numbers. */
    stats(): Promise<ConnectionStats[]>;
    close(): void;
    private channel;
    private shut;
    /** Whether the page and, as far as known, the token allow the way through the server. */
    private mayRelay;
    private dialRelay;
    private dial;
}
