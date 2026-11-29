import { basename } from 'node:path';
import { COMPOSE_FILE_NAMES, findFiles, LOCAL_OVERRIDE_FILE_NAMES, OVERRIDE_FILE_NAMES } from './files.ts';
import type { IgnoreChecker } from './git-ignore.ts';

export interface ComposeLayers {
    /** Base file, then the Compose override, then the local override. Empty when there is no base file. */
    paths: string[];
    warnings: string[];
}

function warnWhenAmbiguous(label: string, kind: string, files: string[], warnings: string[]): void {
    if (files.length > 1) {
        const names = files.map((file) => basename(file)).join(', ');
        warnings.push(`${label}: found multiple ${kind} (${names}); using ${basename(files[0]!)}`);
    }
}

/** Every candidate file found in one directory, per layer, each list in order of preference. */
export interface LayerCandidates {
    bases: string[];
    overrides: string[];
    locals: string[];
}

export function findLayerCandidates(dir: string, explicitName: string | undefined): LayerCandidates {
    return {
        bases: findFiles(dir, explicitName ? [explicitName] : COMPOSE_FILE_NAMES),
        overrides: findFiles(dir, OVERRIDE_FILE_NAMES),
        locals: findFiles(dir, LOCAL_OVERRIDE_FILE_NAMES),
    };
}

/**
 * The compose files of one directory, layered the way `docker compose` does by default
 * (base, then override) plus lokal's gitignored local override.
 */
export function resolveLayers(
    dir: string,
    label: string,
    explicitName: string | undefined,
    isIgnored: IgnoreChecker,
): ComposeLayers {
    const { bases, overrides, locals } = findLayerCandidates(dir, explicitName);
    if (bases.length === 0) {
        return { paths: [], warnings: [] };
    }
    const warnings: string[] = [];
    warnWhenAmbiguous(label, 'compose files', bases, warnings);
    warnWhenAmbiguous(label, 'override files', overrides, warnings);
    warnWhenAmbiguous(label, 'local override files', locals, warnings);
    const local = locals[0];
    if (local && isIgnored(local) === false) {
        warnings.push(`${label}: ${basename(local)} is not gitignored; add it to .gitignore to avoid committing it`);
    }
    const layers = [bases[0], overrides[0], local];
    return { paths: layers.filter((file): file is string => file !== undefined), warnings };
}
