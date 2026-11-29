import { existsSync, statSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { findComposeFile } from '../compose/files.ts';
import { LokalError } from '../errors.ts';
import { projectPaths, readYamlFile } from '../home.ts';
import { type AppDeclaration, LOKAL_FILE, validateLokalFile } from './schema.ts';

export interface ResolvedApp {
    name: string;
    path: string;
    repo?: string | undefined;
    /** Whether the app directory exists on disk. */
    present: boolean;
    /** The app's compose file, when the directory has one. */
    composeFile: string | undefined;
}

export interface Project {
    name: string;
    dir: string;
    workspace: string;
    /** Explicit app compose file name from lokal.yaml; the Docker Compose defaults apply when unset. */
    composeFileName: string | undefined;
    /** The project-level compose file, when the project directory has one. */
    projectComposeFile: string | undefined;
    apps: ResolvedApp[];
}

/** Per-user settings from ~/.lokal/projects/<name>/config.yaml. */
interface UserConfig {
    workspace?: string;
    apps?: Record<string, { path?: string }>;
}

const DEFAULT_WORKSPACE = '..';

function isDirectory(path: string): boolean {
    return existsSync(path) && statSync(path).isDirectory();
}

function resolveApp(
    name: string,
    declaration: AppDeclaration,
    user: UserConfig,
    workspace: string,
    composeFileName: string | undefined,
): ResolvedApp {
    const configuredPath = user.apps?.[name]?.path ?? declaration.path;
    const path = isAbsolute(configuredPath) ? configuredPath : resolve(workspace, configuredPath);
    const present = isDirectory(path);
    return {
        name,
        path,
        repo: declaration.repo,
        present,
        composeFile: present ? findComposeFile(path, composeFileName) : undefined,
    };
}

/** Reads <dir>/lokal.yaml and merges the user's per-project config. */
export function loadProject(dir: string, home?: string): Project {
    const file = join(dir, LOKAL_FILE);
    const raw = readYamlFile<unknown>(file);
    if (raw === undefined) {
        throw new LokalError(`${file} not found`);
    }
    const declared = validateLokalFile(raw, file);
    const user = readYamlFile<UserConfig>(projectPaths(declared.name, home).config) ?? {};
    const workspace = resolve(dir, user.workspace ?? declared.workspace ?? DEFAULT_WORKSPACE);
    const apps = Object.entries(declared.apps).map(([name, declaration]) => {
        return resolveApp(name, declaration, user, workspace, declared.compose?.file);
    });
    return {
        name: declared.name,
        dir: resolve(dir),
        workspace,
        composeFileName: declared.compose?.file,
        projectComposeFile: findComposeFile(dir),
        apps,
    };
}
