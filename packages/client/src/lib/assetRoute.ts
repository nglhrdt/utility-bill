export function parseAssetRoute(path: string): number | null {
  const match = /^\/assets\/([1-9]\d*)$/.exec(path);
  if (!match) return null;
  const assetId = Number(match[1]);
  return assetId <= 2147483647 ? assetId : null;
}

export function isAssetRoute(path: string): boolean {
  return path === "/assets" || path === "/assets/new" || parseAssetRoute(path) !== null;
}
