// A single account owns the cached page. Replacing the entry also prevents
// an older in-flight request from repopulating it after a read or sign-out.
export function firstPageCache<T>(fetchPage: (account: string) => Promise<T>) {
  let entry: { account: string; page: Promise<T>; freshUntil: number } | undefined;
  return {
    load(account: string, force = false) {
      if (entry?.account === account &&
          (entry.freshUntil === Infinity || (!force && Date.now() < entry.freshUntil))) {
        return entry.page;
      }
      const current = { account, page: fetchPage(account), freshUntil: Infinity };
      entry = current;
      current.page.then(
        () => { current.freshUntil = Date.now() + 60_000; },
        () => { if (entry === current) entry = undefined; },
      );
      return current.page;
    },
    clear() { entry = undefined; },
  };
}
