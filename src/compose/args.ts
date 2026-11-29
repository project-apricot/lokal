import { LokalError } from '../errors.ts';

/** Compose global flags that take a value, as `--flag value` or `--flag=value`. */
const GLOBAL_FLAGS_WITH_VALUE = new Set(['--profile', '--env-file', '--progress', '--ansi', '--parallel']);
const GLOBAL_BOOLEAN_FLAGS = new Set(['--compatibility', '--dry-run', '--verbose', '--all-resources']);

/** Flags lokal sets itself from the project, so users may not pass them. */
const FLAGS_OWNED_BY_LOKAL = new Set(['-f', '--file', '-p', '--project-name', '--project-directory']);

/** Subcommand flags that consume the next argument, so it is not mistaken for a service. */
export const BUILD_FLAGS_WITH_VALUE = new Set([
    '--build-arg', '--builder', '-m', '--memory', '--print-compat', '--provenance', '--sbom', '--ssh',
]);
export const UP_FLAGS_WITH_VALUE = new Set([
    '--attach', '--exit-code-from', '--no-attach', '--pull', '-t', '--timeout', '--scale', '--wait-timeout',
]);

export interface SplitArgs {
    globals: string[];
    subcommand: string | undefined;
    rest: string[];
}

export interface LokalFlags {
    /** `--skip-hooks`: do not run lifecycle hooks. */
    skipHooks: boolean;
    /** Everything that is not a lokal flag. */
    rest: string[];
}

export interface Targets {
    targets: string[];
    passthrough: string[];
    /** True when the user named at least one service. */
    explicit: boolean;
}

function flagName(arg: string): string {
    return arg.split('=')[0] ?? arg;
}

function assertNotOwnedByLokal(arg: string): void {
    const name = flagName(arg);
    const isAttachedShortForm = /^-[fp]./.test(arg);
    if (FLAGS_OWNED_BY_LOKAL.has(name) || isAttachedShortForm) {
        throw new LokalError(
            `${name} is managed by lokal (project name and generated compose file) and cannot be passed.`,
        );
    }
}

/** Separates compose global flags (before the subcommand) from the subcommand and its arguments. */
export function splitComposeArgs(args: string[]): SplitArgs {
    const globals: string[] = [];
    let index = 0;
    while (index < args.length) {
        const arg = args[index]!;
        assertNotOwnedByLokal(arg);
        const name = flagName(arg);
        if (GLOBAL_BOOLEAN_FLAGS.has(name)) {
            globals.push(arg);
            index += 1;
        } else if (GLOBAL_FLAGS_WITH_VALUE.has(name)) {
            globals.push(arg);
            index += 1;
            if (!arg.includes('=')) {
                const value = args[index];
                if (value === undefined) {
                    throw new LokalError(`${name} requires a value`);
                }
                globals.push(value);
                index += 1;
            }
        } else {
            break;
        }
    }
    return { globals, subcommand: args[index], rest: args.slice(index + 1) };
}

/** Pulls lokal's own flags out of `build` / `up` arguments. */
export function extractLokalFlags(args: string[]): LokalFlags {
    const rest = args.filter((arg) => arg !== '--skip-hooks');
    return { skipHooks: rest.length !== args.length, rest };
}

/**
 * Positional arguments that name a known service are targets; everything else passes through
 * to docker unchanged. With no service named, every buildable service is a target.
 */
export function resolveTargets(
    args: string[],
    services: string[],
    buildable: string[],
    flagsWithValue: Set<string> = BUILD_FLAGS_WITH_VALUE,
): Targets {
    const known = new Set(services);
    const targets: string[] = [];
    const passthrough: string[] = [];
    let index = 0;
    while (index < args.length) {
        const arg = args[index]!;
        index += 1;
        if (arg.startsWith('-')) {
            passthrough.push(arg);
            const takesValue = flagsWithValue.has(arg) && !arg.includes('=');
            if (takesValue && index < args.length) {
                passthrough.push(args[index]!);
                index += 1;
            }
        } else if (known.has(arg)) {
            targets.push(arg);
        } else {
            passthrough.push(arg);
        }
    }
    if (targets.length > 0) {
        return { targets, passthrough, explicit: true };
    }
    return { targets: [...buildable], passthrough, explicit: false };
}
