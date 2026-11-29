import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { parse, stringify } from 'yaml';
import { LokalError } from './errors.ts';

export interface GlobalConfig {
    projects: Record<string, string>;
    default?: string;
}

export interface ProjectPaths {
    root: string;
    config: string;
    cacheDir: string;
    rootCompose: string;
}

const PRIVATE_DIR_MODE = 0o700;
const PRIVATE_FILE_MODE = 0o600;

export function lokalHome(env: NodeJS.ProcessEnv = process.env): string {
    const configured = env.LOKAL_HOME;
    if (configured) {
        return configured;
    }
    return join(homedir(), '.lokal');
}

export function projectPaths(name: string, home: string = lokalHome()): ProjectPaths {
    const root = join(home, 'projects', name);
    return {
        root,
        config: join(root, 'config.yaml'),
        cacheDir: join(root, 'cache'),
        rootCompose: join(root, 'cache', 'compose.yaml'),
    };
}

/** Writes a file with mode 0600, creating parent directories with mode 0700. */
export function writePrivate(file: string, content: string): void {
    mkdirSync(dirname(file), { recursive: true, mode: PRIVATE_DIR_MODE });
    writeFileSync(file, content, { mode: PRIVATE_FILE_MODE });
    chmodSync(file, PRIVATE_FILE_MODE);
}

export function readYamlFile<T>(file: string): T | undefined {
    if (!existsSync(file)) {
        return undefined;
    }
    try {
        const parsed: unknown = parse(readFileSync(file, 'utf8'));
        return (parsed ?? undefined) as T | undefined;
    } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new LokalError(`${file}: invalid YAML: ${reason}`);
    }
}

export function readGlobalConfig(home: string = lokalHome()): GlobalConfig {
    const raw = readYamlFile<Partial<GlobalConfig>>(join(home, 'config.yaml'));
    const config: GlobalConfig = { projects: raw?.projects ?? {} };
    if (raw?.default) {
        config.default = raw.default;
    }
    return config;
}

export function writeGlobalConfig(config: GlobalConfig, home: string = lokalHome()): void {
    mkdirSync(home, { recursive: true, mode: PRIVATE_DIR_MODE });
    writeFileSync(join(home, 'config.yaml'), stringify(config));
}
