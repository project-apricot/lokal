import { LokalError } from '../errors.ts';
import { isValidName, NAME_RE } from '../names.ts';

export const LOKAL_FILE = 'lokal.yaml';

export interface AppDeclaration {
    path: string;
    repo?: string;
}

export interface LokalFile {
    name: string;
    workspace?: string;
    apps: Record<string, AppDeclaration>;
    compose?: { file?: string };
}

type Fail = (message: string) => never;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validateApp(name: string, declaration: unknown, fail: Fail): void {
    if (!isValidName(name)) {
        fail(`app name "${name}" must match ${NAME_RE}`);
    }
    if (!isRecord(declaration) || typeof declaration.path !== 'string' || declaration.path === '') {
        fail(`apps.${name}.path is required`);
        return;
    }
    if (declaration.repo !== undefined && typeof declaration.repo !== 'string') {
        fail(`apps.${name}.repo must be a string`);
    }
}

function validateCompose(compose: unknown, fail: Fail): void {
    if (compose === undefined) {
        return;
    }
    if (!isRecord(compose)) {
        fail('"compose" must be a mapping');
        return;
    }
    if (compose.file !== undefined && typeof compose.file !== 'string') {
        fail('"compose.file" must be a string');
    }
}

/** Hand-rolled equivalent of schemas/lokal.schema.json (no validator dependency). */
export function validateLokalFile(raw: unknown, source: string = LOKAL_FILE): LokalFile {
    const fail: Fail = (message) => {
        throw new LokalError(`${source}: ${message}`);
    };
    if (!isRecord(raw)) {
        return fail('must be a YAML mapping');
    }
    if (typeof raw.name !== 'string' || !isValidName(raw.name)) {
        fail(`"name" is required and must match ${NAME_RE}`);
    }
    if (raw.workspace !== undefined && typeof raw.workspace !== 'string') {
        fail('"workspace" must be a string');
    }
    if (!isRecord(raw.apps)) {
        return fail('"apps" is required and must be a mapping');
    }
    for (const [name, declaration] of Object.entries(raw.apps)) {
        validateApp(name, declaration, fail);
    }
    validateCompose(raw.compose, fail);
    return raw as unknown as LokalFile;
}
