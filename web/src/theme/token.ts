// token('--spec-1') -> current CSS custom property value. Cached.
const cache = new Map<string, string>();
export function token(name: string) {
  let v = cache.get(name);
  if (v === undefined) {
    v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    cache.set(name, v);
  }
  return v;
}
