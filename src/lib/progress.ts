"use client";
/** Tiny global fetch-progress store: any page can flag background
 *  fetching so the top hairline bar slides while data loads. */
let fetching = false;
const listeners = new Set<() => void>();
export function setGlobalFetching(v: boolean) {
  if (fetching === v) return;
  fetching = v;
  listeners.forEach((l) => l());
}
export function subscribeGlobalFetching(l: () => void) {
  listeners.add(l);
  return () => { listeners.delete(l); };
}
export function getGlobalFetching() { return fetching; }
