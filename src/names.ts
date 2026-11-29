/** Valid project and app names; also used for directory names under ~/.lokal. */
export const NAME_RE = /^[a-z0-9][a-z0-9_-]*$/;

export function isValidName(value: string): boolean {
    return NAME_RE.test(value);
}
