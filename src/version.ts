declare const __BUILD_TIME__: string | undefined;
declare const __GIT_COMMIT__: string | undefined;

export const APP_VERSION = '1.026';

export const BUILD_TIME_ISO =
  typeof __BUILD_TIME__ !== 'undefined' && __BUILD_TIME__
    ? __BUILD_TIME__
    : new Date().toISOString();

export const GIT_COMMIT_SHA =
  typeof __GIT_COMMIT__ !== 'undefined' && __GIT_COMMIT__ ? __GIT_COMMIT__ : 'local';

/**
 * Formats the technical hover tooltip for the subtle footer version label:
 * e.g. `ExileWeight v1.023 · Build: 2026-12-08 12:40 UTC · preview`
 */
export function formatVersionTooltip(
  version: string = APP_VERSION,
  buildTimeIso: string = BUILD_TIME_ISO,
  commitSha: string = GIT_COMMIT_SHA
): string {
  let formattedTime = buildTimeIso;
  const parsed = new Date(buildTimeIso);
  if (!Number.isNaN(parsed.getTime())) {
    const yyyy = parsed.getUTCFullYear();
    const mm = String(parsed.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(parsed.getUTCDate()).padStart(2, '0');
    const hh = String(parsed.getUTCHours()).padStart(2, '0');
    const min = String(parsed.getUTCMinutes()).padStart(2, '0');
    formattedTime = `${yyyy}-${mm}-${dd} ${hh}:${min} UTC`;
  }
  const sha = commitSha?.trim() || 'local';
  return `ExileWeight v${version} · Build: ${formattedTime} · ${sha}`;
}
