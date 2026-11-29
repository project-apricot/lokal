import { existsSync } from 'node:fs';
import { join } from 'node:path';

/** The file names Docker Compose looks for by default, in order of preference. */
export const COMPOSE_FILE_NAMES = ['compose.yaml', 'compose.yml', 'docker-compose.yaml', 'docker-compose.yml'];

/**
 * Docker Compose's override files, in its order of preference (note: `.yml` before `.yaml`).
 * The lookup does not depend on which base file was found.
 */
export const OVERRIDE_FILE_NAMES = [
    'compose.override.yml',
    'compose.override.yaml',
    'docker-compose.override.yml',
    'docker-compose.override.yaml',
];

/** lokal's per-checkout layer on top of the override; meant to be gitignored. */
export const LOCAL_OVERRIDE_FILE_NAMES = OVERRIDE_FILE_NAMES.map((name) => name.replace('.override.', '.override.local.'));

/** Every file from `names` that exists in `dir`, in the order given. */
export function findFiles(dir: string, names: string[]): string[] {
    return names.map((name) => join(dir, name)).filter((file) => existsSync(file));
}

/** The base compose file: the first default name found, or only `explicitName` when configured. */
export function findComposeFile(dir: string, explicitName?: string): string | undefined {
    return findFiles(dir, explicitName ? [explicitName] : COMPOSE_FILE_NAMES)[0];
}
