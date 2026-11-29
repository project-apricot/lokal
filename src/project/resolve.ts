import { existsSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { LokalError } from '../errors.ts';
import type { GlobalConfig } from '../home.ts';
import { loadProject } from './load.ts';
import { LOKAL_FILE } from './schema.ts';

export interface ResolveInput {
    /** Value of --project. */
    flag?: string | undefined;
    env?: NodeJS.ProcessEnv;
    cwd: string;
    global: GlobalConfig;
    home?: string;
}

/** Walks up from `start` to the first directory containing `file`. */
export function findUp(start: string, file: string): string | undefined {
    let dir = resolve(start);
    while (!existsSync(join(dir, file))) {
        const parent = dirname(dir);
        if (parent === dir) {
            return undefined;
        }
        dir = parent;
    }
    return dir;
}

function isInside(child: string, parent: string): boolean {
    return child === parent || child.startsWith(parent + sep);
}

/** A reference is a registered project name, or a path to a directory with lokal.yaml. */
function resolveReference(reference: string, origin: string, input: ResolveInput): string {
    const registered = input.global.projects[reference];
    if (registered) {
        return registered;
    }
    const candidate = resolve(input.cwd, reference);
    const looksLikePath = reference.includes('/') || existsSync(candidate);
    if (looksLikePath && existsSync(join(candidate, LOKAL_FILE))) {
        return candidate;
    }
    throw new LokalError(
        `${origin}: "${reference}" is neither a registered project nor a directory with ${LOKAL_FILE}`,
    );
}

/** Finds a registered project one of whose apps contains the working directory. */
function findProjectOwningPath(input: ResolveInput): string | undefined {
    const here = resolve(input.cwd);
    for (const dir of Object.values(input.global.projects)) {
        try {
            const project = loadProject(dir, input.home);
            if (project.apps.some((app) => isInside(here, app.path))) {
                return dir;
            }
        } catch {
            // A registered project that no longer loads cannot own this path.
        }
    }
    return undefined;
}

function defaultProjectDir(global: GlobalConfig): string | undefined {
    if (!global.default) {
        return undefined;
    }
    return global.projects[global.default];
}

/**
 * Returns the project directory (the one containing lokal.yaml). First match wins:
 * --project, LOKAL_PROJECT, lokal.yaml above the cwd, an owning app, then the default.
 */
export function resolveProjectDir(input: ResolveInput): string {
    const env = input.env ?? process.env;
    if (input.flag) {
        return resolveReference(input.flag, '--project', input);
    }
    if (env.LOKAL_PROJECT) {
        return resolveReference(env.LOKAL_PROJECT, 'LOKAL_PROJECT', input);
    }
    const walkedUp = findUp(input.cwd, LOKAL_FILE);
    if (walkedUp) {
        return walkedUp;
    }
    const owner = findProjectOwningPath(input);
    if (owner) {
        return owner;
    }
    const fallback = defaultProjectDir(input.global);
    if (fallback) {
        return fallback;
    }
    throw new LokalError(
        'No project found. Use --project, set LOKAL_PROJECT, run inside a project directory, ' +
            'or register one with "lokal project add <dir>".',
    );
}
