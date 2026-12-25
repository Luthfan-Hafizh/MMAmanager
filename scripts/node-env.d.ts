// Minimal Node globals for the check scripts (they are bundled and run by Node).
declare const process: {
  argv: string[];
  env: Record<string, string | undefined>;
  execPath: string;
  exit(code?: number): never;
  stdout: { write(s: string): boolean };
  /** To and from the process that started this one (node:child_process fork). */
  send?(m: unknown): boolean;
  on<T>(event: "message", got: (m: T) => void): void;
};
interface NodeBuffer extends Uint8Array {
  toString(encoding: "base64"): string;
}
declare const Buffer: { from(text: string, encoding: "base64"): NodeBuffer; from(bytes: ArrayBufferLike): NodeBuffer };
declare module "node:fs" {
  export function writeFileSync(path: string, data: string): void;
  export function readFileSync(path: string, encoding: "utf8"): string;
  export function readdirSync(path: string): string[];
  export function existsSync(path: string): boolean;
  export function mkdtempSync(prefix: string): string;
  export function rmSync(path: string, o: { recursive: boolean; force: boolean }): void;
}
declare module "node:child_process" {
  interface Child {
    on(event: "exit", done: (code: number | null) => void): Child;
  }
  export function spawn(command: string, args: string[], o: { stdio: "inherit" }): Child;
  interface Fork {
    on<T>(event: "message", got: (m: T) => void): Fork;
    send(m: unknown): boolean;
    kill(): boolean;
  }
  export function fork(script: string, args: string[]): Fork;
}
declare module "node:os" {
  export function tmpdir(): string;
  export function availableParallelism(): number;
  export function freemem(): number;
}
declare module "node:url" {
  export function fileURLToPath(url: string): string;
}
declare module "node:worker_threads" {
  export const isMainThread: boolean;
  export const workerData: unknown;
  export const parentPort: { postMessage(m: unknown): void } | null;
  export class Worker {
    constructor(file: string, o: { workerData: unknown });
    once<T>(event: "message", got: (m: T) => void): this;
    once(event: "error", got: (e: Error) => void): this;
    once(event: "exit", got: (code: number) => void): this;
  }
}
declare module "node:path" {
  export function join(...parts: string[]): string;
}
declare module "node:zlib" {
  export function gzipSync(text: string): Uint8Array;
}
