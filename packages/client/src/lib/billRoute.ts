export function parseBillRoute(path: string): { assetId: number; year: number } | null {
  const match = /^\/utility-bills\/([1-9]\d*)\/(\d{4})$/.exec(path);
  if (!match) return null;
  const assetId = Number(match[1]);
  const year = Number(match[2]);
  return assetId <= 2147483647 && year >= 1900 ? { assetId, year } : null;
}
