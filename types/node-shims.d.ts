// The few Node APIs the tools and the data build use. A local stand-in for @types/node,
// which is not an approved dependency. Add a declaration here when new code needs one.
declare module 'node:fs' {
  export function readFileSync(path: URL | string, encoding: 'utf8'): string;
  export function readFileSync(path: URL | string): Uint8Array;
  export function writeFileSync(path: URL | string, data: string): void;
}
declare module 'node:zlib' {
  export function gzipSync(data: string): { length: number };
}
declare module 'node:v8' {
  export function setFlagsFromString(flags: string): void;
  export function getHeapStatistics(): { used_heap_size: number };
}
declare module 'node:vm' {
  export function runInNewContext(code: string): unknown;
}
declare module 'node:child_process' {
  export function spawn(command: string, args: string[], options: { stdio: unknown[] }): { on(event: string, heard: (message: any) => void): void; send(message: unknown): void; disconnect(): void };
}
declare module 'node:os' {
  export function availableParallelism(): number;
}
declare const process: { argv: string[]; exitCode?: number; exit(code?: number): never; execPath: string; send?(message: unknown): void; on(event: string, heard: (message: any) => void): void };
