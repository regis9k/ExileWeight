export const APP_VERSION = '1.042';

export const BUILD_TIME: string =
  typeof __BUILD_TIME__ !== 'undefined' ? __BUILD_TIME__ : new Date().toISOString();

export const GIT_COMMIT: string =
  typeof __GIT_COMMIT__ !== 'undefined' ? __GIT_COMMIT__ : 'local';

export function formatVersionTooltip(
  version: string = APP_VERSION,
  buildTimeIso: string = BUILD_TIME,
  gitCommit: string = GIT_COMMIT
): string {
  const date = new Date(buildTimeIso);
  let formattedDate = buildTimeIso;
  if (!Number.isNaN(date.getTime())) {
    const yyyy = date.getUTCFullYear();
    const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(date.getUTCDate()).padStart(2, '0');
    const hh = String(date.getUTCHours()).padStart(2, '0');
    const min = String(date.getUTCMinutes()).padStart(2, '0');
    formattedDate = `${yyyy}-${mm}-${dd} ${hh}:${min} UTC`;
  }
  return `ExileWeight v${version} · Build: ${formattedDate} · ${gitCommit}`;
}
