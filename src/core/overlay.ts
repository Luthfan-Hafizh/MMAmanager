// A copy of something large that costs nothing until it's written to. Everything read comes from the
// original; a part is copied the moment something in it changes, and only the copy changes. So the
// game's own code can run on a world to see what would come of it (story/look.ts), and the world never
// hears of it. For plain data only: objects and lists, as a save has.

export function overlay<T extends object>(root: T): T {
  /** The original's stand-in, one each, so two ways to the same thing are the same thing here too. */
  const faces = new WeakMap<object, object>();
  const wrap = (v: unknown): unknown => (v !== null && typeof v === "object" ? face(v) : v);
  const face = (from: object): object => {
    const had = faces.get(from);
    if (had) return had;
    let now: Record<PropertyKey, unknown> = from as never;
    let mine = false;
    const own = () => {
      if (mine) return now;
      now = (Array.isArray(from) ? (from as unknown[]).slice() : { ...from }) as never;
      mine = true;
      return now;
    };
    const p: object = new Proxy(Array.isArray(from) ? [] : {}, {
      get: (_, k) => wrap(now[k]),
      set: (_, k, v) => {
        own()[k] = v;
        return true;
      },
      has: (_, k) => k in now,
      deleteProperty: (_, k) => {
        delete own()[k];
        return true;
      },
      ownKeys: () => Reflect.ownKeys(now),
      getOwnPropertyDescriptor: (_, k) => {
        const d = Reflect.getOwnPropertyDescriptor(now, k);
        if (!d) return undefined;
        return k === "length" && Array.isArray(from) ? { ...d, value: now.length } : { value: wrap(now[k]), writable: true, enumerable: d.enumerable, configurable: true };
      },
    });
    faces.set(from, p);
    // What's put into the copy and read again is itself already.
    faces.set(p, p);
    return p;
  };
  return face(root) as T;
}
