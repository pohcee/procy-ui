import { DirectError } from './errors';
export declare const BLOCK: number;
export interface FetchOptions {
    /** Higher first; 0 by default. It can be changed while the file is on its way. */
    priority?: number;
    /** Start here instead of at the file's beginning: a multiple of 256 KiB (DirectFile.received is one). */
    offset?: number;
    /** With offset: DirectFile.etag of the part that is there. A file that changed since fails with "changed". */
    etag?: string;
    /** How much may be on its way or waiting to be read. 8 MiB by default. */
    ahead?: number;
    signal?: AbortSignal;
}
/** A piece that was asked for. */
export interface Piece {
    file: DirectFile;
    off: number;
    retries: number;
}
/** What a file needs of its client. */
export interface Owner {
    wake(): void;
    drop(f: DirectFile): void;
}
/** A file on its way. Read it with stream() or give it to a worker with pipe(), one of them, once. */
export declare class DirectFile {
    private owner;
    readonly id: string;
    /** The size, once known. */
    size?: number;
    /** Stands for the file's content, once known. */
    etag?: string;
    /** Bytes that arrived, were checked and given to the reader, counted from the file's beginning. */
    received: number;
    /** Ends when the reader has everything, or with a DirectError. */
    readonly done: Promise<void>;
    /** @internal */ retry: Piece[];
    private next;
    private read;
    private limit;
    private ready;
    private sink?;
    private over;
    private resolve;
    private reject;
    private prio;
    /** @internal */
    constructor(owner: Owner, id: string, o: FetchOptions, size?: number);
    get priority(): number;
    set priority(p: number);
    cancel(): void;
    /** The file as ordered chunks. Not reading it stops it from being asked for. */
    stream(): ReadableStream<Uint8Array<ArrayBuffer>>;
    /** Sends the file through the port, for receiveFile() in a worker, which must have the other port. */
    pipe(port: MessagePort): void;
    private attach;
    private consumed;
    /** @internal The next piece to ask for, if there is one that the reader has room for. */
    take(): Piece | undefined;
    private asked;
    /** @internal A piece arrived and was checked. */
    arrived(off: number, buf: ArrayBuffer, size: number, etag: string): void;
    private flush;
    private failed?;
    /** @internal */
    fail(e: DirectError): void;
}
