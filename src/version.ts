// Increment APP_VERSION by +0.001 (e.g. 1.000 -> 1.001 -> 1.002 -> 1.003 -> 1.004 -> 1.005 -> 1.006 -> 1.007) on every update so AI Studio preview and Vercel production builds can be compared at a glance.
export const APP_VERSION = '1.007';

export function formatBuildDateTime(isoTimestamp: string): string {
  if (!isoTimestamp) return 'local';
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) return isoTimestamp;
  const yyyy = parsed.getUTCFullYear();
  const mm = String(parsed.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(parsed.getUTCDate()).padStart(2, '0');
  const hh = String(parsed.getUTCHours()).padStart(2, '0');
  const min = String(parsed.getUTCMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min} UTC`;
}

export function formatVersionTooltip(
  version: string = APP_VERSION,
  buildTimeIso: string = typeof __BUILD_TIME__ !== 'undefined' ? __BUILD_TIME__ : '',
  gitCommit: string = typeof __GIT_COMMIT__ !== 'undefined' ? __GIT_COMMIT__ : 'preview'
): string {
  const formattedDate = formatBuildDateTime(buildTimeIso);
  const commitLabel = gitCommit && gitCommit.trim() ? gitCommit.trim() : 'preview';
  return `ExileWeight v${version} · Build: ${formattedDate} · ${commitLabel}`;
}
