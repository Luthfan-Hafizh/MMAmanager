// A script's work in several threads at once: the same file is started again in each thread with one
// part of the work, and does only that. The parts must not depend on each other, so the result is
// the same however many threads there are.
//
//   const part = threadPart<MyPart>();
//   if (part) reply(doPart(part));
//   else { const results = await inThreads<MyPart, MyResult>(parts, jobsFrom(args)); ... }

import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";

/** The part this thread was started for, or null in the program itself. */
export function threadPart<T>(): T | null {
  return isMainThread ? null : (workerData as T);
}

/** Send a part's result back. */
export function reply<R>(r: R): void {
  parentPort!.postMessage(r);
}

/** --jobs=N, or all but a third of the processor, so the computer stays usable. */
export function jobsFrom(args: string[]): number {
  const n = Number(args.find((a) => a.startsWith("--jobs="))?.slice(7));
  return n > 0 ? n : Math.max(1, Math.floor((availableParallelism() * 2) / 3));
}

/** Every part in a thread of its own, at most `jobs` at a time; the results in the order of the parts. */
export async function inThreads<T, R>(parts: T[], jobs: number): Promise<R[]> {
  const file = fileURLToPath(import.meta.url);
  const out: R[] = new Array(parts.length);
  let next = 0;
  const lane = async (): Promise<void> => {
    while (next < parts.length) {
      const k = next++;
      out[k] = await new Promise<R>((done, fail) => {
        const t = new Worker(file, { workerData: parts[k] });
        t.once("message", done);
        t.once("error", fail);
        t.once("exit", (code) => code && fail(new Error(`part ${k} stopped with code ${code}`)));
      });
    }
  };
  await Promise.all(Array.from({ length: Math.min(jobs, parts.length) }, lane));
  return out;
}
