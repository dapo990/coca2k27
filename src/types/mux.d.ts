declare module 'mux.js/lib/mp4/transmuxer' {
  export class Transmuxer {
    constructor(options?: {
      keepOriginalTimestamps?: boolean;
      remux?: boolean;
    });
    on(event: 'data', listener: (segment: { initSegment: Uint8Array; data: Uint8Array }) => void): void;
    on(event: 'done', listener: () => void): void;
    on(event: 'error', listener: (err: unknown) => void): void;
    push(data: Uint8Array): void;
    flush(): void;
  }
}
