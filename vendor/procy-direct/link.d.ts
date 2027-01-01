import { type Code } from './errors';
import { type DirectFile, type Piece } from './file';
export interface FileInfo {
    id: string;
    size?: number;
}
/** What a link tells its client. */
export interface LinkEvents {
    granted(m: {
        n: number;
        files: FileInfo[];
        more: boolean;
        expiresIn: number;
    }): void;
    refused(n: number, code: Code): void;
    wake(): void;
    bye(code: Code): void;
    closed(link: Link): void;
}
/** One WebRTC connection. */
export declare class Link {
    private ev;
    readonly pc: RTCPeerConnection;
    private control;
    private data;
    private asked;
    private lastR;
    private outstanding;
    private rate;
    private counted;
    private since;
    private pieceGuess;
    private lostTimer?;
    /** Bytes of files received, with what was thrown away. */
    bytes: number;
    open: boolean;
    over: boolean;
    readonly opened: Promise<boolean>;
    private setOpened;
    constructor(cfg: RTCConfiguration, ev: LinkEvents);
    /** The offer with every address in it. It waits for the STUN servers `wait` ms at most. */
    offer(wait: number): Promise<string>;
    answer(sdp: string): Promise<void>;
    close(): void;
    private again;
    private window;
    /** Whether it can take another request, and how soon that would be served: seconds of work ahead of it. */
    room(): number | undefined;
    ask(p: Piece): void;
    add(n: number, token: string): void;
    /** Forgets what was asked for a file. */
    cancel(f: DirectFile): void;
    private forget;
    private onControl;
    private onData;
    private check;
    private finish;
    /** Seconds to the device and back, and how the two reach each other ("srflx/prflx": the browser's end, then the device's). */
    path(): Promise<{
        rtt?: number;
        path?: string;
    }>;
}
