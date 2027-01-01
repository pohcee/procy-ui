import { type Code } from './errors';
import type { Wire } from './stream';
type Bytes = Uint8Array<ArrayBuffer>;
/** This browser's key for a connection through the server; a token names its fingerprint. */
export interface RelayKey {
    pair: CryptoKeyPair;
    raw: Bytes;
    fingerprint: string;
}
export declare function relayKey(): Promise<RelayKey>;
/** One connection through the server. */
export declare class Relay {
    private ws;
    private closed;
    open: boolean;
    private over;
    private wires;
    private next;
    private sealing;
    private opening;
    private outN;
    private inN;
    private out;
    private in;
    private sent;
    private received;
    private opened;
    private failed;
    constructor(ws: WebSocket, closed: (code?: Code) => void);
    get streams(): number;
    /** Connects to the device with this fingerprint; '' takes any, for a test that Procy itself introduces. */
    connect(key: RelayKey, token: string, device: string, timeout: number): Promise<void>;
    wire(): Wire;
    close(code?: Code): void;
    stats(): Promise<{
        open: boolean;
        streams: number;
        way: "relay";
        path: string;
        sent: number;
        received: number;
    }>;
    private send;
    private got;
    private take;
    private end;
}
export {};
