import { LokalError } from '../errors.ts';
import { splitCommand } from './command.ts';

/** Well-known hook points. Only pre_build exists for now. */
export type HookName = 'pre_build';

export interface HookSpec {
    command: string[];
    environment: Record<string, string>;
}

type Scalar = string | number | boolean;

/** `null` marks a variable to unset when entries with the same id are merged. */
type EnvironmentEntries = Record<string, string | null>;

/** One list item as written; `command` may be absent when a later item with the same id supplies it. */
interface RawEntry {
    id: string | undefined;
    command: string[] | undefined;
    environment: EnvironmentEntries;
    /** Position of the first item with this id, for error messages. */
    index: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isScalar(value: unknown): value is Scalar {
    return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
}

function parseCommand(raw: unknown, where: string): string[] | undefined {
    if (raw === undefined) {
        return undefined;
    }
    const command = typeof raw === 'string' ? splitCommand(raw) : parseCommandList(raw, where);
    if (command.length === 0) {
        throw new LokalError(`${where}.command is required`);
    }
    return command;
}

function parseCommandList(raw: unknown, where: string): string[] {
    if (!Array.isArray(raw)) {
        throw new LokalError(`${where}.command must be a string or a list`);
    }
    return raw.map((item: unknown) => {
        if (!isScalar(item)) {
            throw new LokalError(`${where}.command items must be strings`);
        }
        return String(item);
    });
}

function parseId(raw: unknown, where: string): string | undefined {
    if (raw === undefined) {
        return undefined;
    }
    if (typeof raw !== 'string' || raw === '') {
        throw new LokalError(`${where}.id must be a non-empty string`);
    }
    return raw;
}

/** Accepts the two Compose forms: a map (KEY: value) or a list ("KEY=value"). */
function parseEnvironment(raw: unknown, where: string): EnvironmentEntries {
    if (raw === undefined) {
        return {};
    }
    if (Array.isArray(raw)) {
        return Object.fromEntries(raw.map((item: unknown) => parseEnvironmentPair(item, where)));
    }
    if (!isRecord(raw)) {
        throw new LokalError(`${where}.environment must be a map or a list`);
    }
    return Object.fromEntries(
        Object.entries(raw).map(([key, value]) => {
            if (value === null) {
                return [key, null];
            }
            if (!isScalar(value)) {
                throw new LokalError(`${where}.environment.${key} must be a scalar`);
            }
            return [key, String(value)];
        }),
    );
}

function parseEnvironmentPair(item: unknown, where: string): [string, string] {
    const separator = typeof item === 'string' ? item.indexOf('=') : -1;
    if (typeof item !== 'string' || separator < 1) {
        throw new LokalError(`${where}.environment list items must look like KEY=value`);
    }
    return [item.slice(0, separator), item.slice(separator + 1)];
}

function parseEntry(raw: unknown, index: number, where: string): RawEntry {
    if (!isRecord(raw)) {
        throw new LokalError(`${where} must be a mapping with a "command"`);
    }
    return {
        id: parseId(raw.id, where),
        command: parseCommand(raw.command, where),
        environment: parseEnvironment(raw.environment, where),
        index,
    };
}

/** A later entry with the same id: its command replaces, its environment merges per key. */
function mergeEntries(base: RawEntry, later: RawEntry): RawEntry {
    return {
        ...base,
        command: later.command ?? base.command,
        environment: { ...base.environment, ...later.environment },
    };
}

/**
 * Compose concatenates the lists of a file and its override, so entries sharing an id arrive
 * as separate items. Merge them into the position of the first; entries without an id stay as they are.
 */
function mergeById(entries: RawEntry[]): RawEntry[] {
    const merged: RawEntry[] = [];
    const positionById = new Map<string, number>();
    for (const entry of entries) {
        const position = entry.id === undefined ? undefined : positionById.get(entry.id);
        if (position === undefined) {
            if (entry.id !== undefined) {
                positionById.set(entry.id, merged.length);
            }
            merged.push(entry);
        } else {
            merged[position] = mergeEntries(merged[position]!, entry);
        }
    }
    return merged;
}

function finalize(entry: RawEntry, where: string): HookSpec {
    if (!entry.command) {
        throw new LokalError(`${where}[${entry.index}].command is required`);
    }
    const environment = Object.entries(entry.environment).filter(
        (pair): pair is [string, string] => pair[1] !== null,
    );
    return { command: entry.command, environment: Object.fromEntries(environment) };
}

/** Validates and merges `x-lokal.hooks.<name>` of one service. A missing hook is an empty list. */
export function parseHooks(service: string, name: HookName, raw: unknown): HookSpec[] {
    const where = `${service}: x-lokal.hooks.${name}`;
    if (raw === undefined) {
        return [];
    }
    if (!Array.isArray(raw)) {
        throw new LokalError(`${where} must be a list`);
    }
    const entries = raw.map((entry: unknown, index) => parseEntry(entry, index, `${where}[${index}]`));
    return mergeById(entries).map((entry) => finalize(entry, where));
}
