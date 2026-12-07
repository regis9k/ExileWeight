export const APP_VERSION = '1.017';

export function formatVersionTooltip(
  version: string = APP_VERSION,
  buildTimeIso: string = typeof __BUILD_TIME__ !== 'undefined' ? __BUILD_TIME__ : '',
  gitCommit: string = typeof __GIT_COMMIT__ !== 'undefined' ? __GIT_COMMIT__ : ''
): string {
  const parts: string[] = [`ExileWeight v${version}`];

  if (buildTimeIso) {
    const parsed = new Date(buildTimeIso);
    if (!Number.isNaN(parsed.getTime())) {
      const yyyy = parsed.getUTCFullYear();
      const mm = String(parsed.getUTCMonth() + 1).padStart(2, '0');
      const dd = String(parsed.getUTCDate()).padStart(2, '0');
      const hh = String(parsed.getUTCHours()).padStart(2, '0');
      const min = String(parsed.getUTCMinutes()).padStart(2, '0');
      parts.push(`Build: ${yyyy}-${mm}-${dd} ${hh}:${min} UTC`);
    }
  }

  if (gitCommit) {
    parts.push(gitCommit);
  }

  return parts.join(' · ');
}
