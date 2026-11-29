export function latestChronological<T>(newestFirst: readonly T[], limit = 200): T[] {
  return newestFirst.slice(0, limit).reverse();
}
