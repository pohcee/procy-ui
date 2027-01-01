/** How much of a stream may be on its way or waiting to be read. */
export declare const WINDOW: number;
/** What a stream runs over: a data channel in the page, a MessagePort in a worker. */
export interface Wire {
    send(m: string | ArrayBuffer): void;
    close(): void;
    onmessage: (m: string | ArrayBuffer) => void;
    onclose: () => void;
}
/**
 * A two-way byte stream to the program on the device. Each direction ends by itself. Cancelling the readable or
 * aborting the writable breaks the whole stream off: the program sees its connection reset.
 */
export declare class DirectStream {
    private wire;
    private window;
    /** Not reading it stops the program from sending more. */
    readonly readable: ReadableStream<Uint8Array<ArrayBuffer>>;
    /** A write is done when the device had room for it. */
    readonly writable: WritableStream<BufferSource>;
    /** Resolves when both directions ended, and rejects with a DirectError when the stream broke. */
    readonly closed: Promise<void>;
    private credit;
    private taken;
    private chunks;
    private inEnd;
    private outEnd;
    private error?;
    private wakeRead?;
    private wakeWrite?;
    private failWrite;
    private resolve;
    private reject;
    private over;
    /** @internal */
    constructor(wire: Wire, window?: number);
    /** Breaks the stream off. */
    abort(): void;
    private say;
    private got;
    private finish;
    private fail;
}
/** The page's end of a data channel. */
export declare function channelWire(dc: RTCDataChannel): Wire;
/** Joins a data channel and a port, whose other end is with a worker's portStream(). Buffers move, and aren't copied. */
export declare function join(wire: Wire, port: MessagePort): void;
/** For a worker: the stream that the page opened with DirectClient.openTo(port), from the port at the other end. */
export declare function portStream(port: MessagePort, o?: {
    window?: number;
}): DirectStream;
