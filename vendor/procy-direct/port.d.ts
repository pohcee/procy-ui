import { type Code } from './errors';
/** What goes through a MessagePort from the page to a worker. Buffers are transferred, not copied. */
export type FromPage = {
    t: 'data';
    buf: ArrayBuffer;
} | {
    t: 'end';
    size: number;
    etag: string;
} | {
    t: 'error';
    code: Code;
    message: string;
};
/** And back. want: the worker can take this many bytes more. */
export type FromWorker = {
    t: 'want';
    n: number;
} | {
    t: 'cancel';
};
/**
 * For the worker: a file that the page sends with DirectFile.pipe(port), as a stream of ordered chunks. The page asks
 * the device for no more than `ahead` bytes that weren't read from the stream yet.
 */
export declare function receiveFile(port: MessagePort, ahead?: number): ReadableStream<Uint8Array<ArrayBuffer>>;
