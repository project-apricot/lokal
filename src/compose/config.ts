import { spawnSync } from 'node:child_process';
import { LokalError } from '../errors.ts';

export interface ServiceInfo {
    build?: { context?: string } | string;
    depends_on?: Record<string, unknown> | string[];
    'x-lokal'?: { hooks?: Record<string, unknown> };
}

export type Services = Record<string, ServiceInfo>;

const MAX_CONFIG_BYTES = 64 * 1024 * 1024;

/** Leading `docker compose -p <project> -f <root>` arguments (without the `docker` binary). */
export function baseArgs(project: string, rootFile: string): string[] {
    return ['compose', '-p', project, '-f', rootFile];
}

function runDocker(args: string[], what: string): string {
    const result = spawnSync('docker', args, { encoding: 'utf8', maxBuffer: MAX_CONFIG_BYTES });
    if (result.error) {
        throw new LokalError(`failed to run docker: ${result.error.message}`);
    }
    if (result.status !== 0) {
        throw new LokalError(`${what} failed:\n${result.stderr}`);
    }
    return result.stdout;
}

/**
 * Reads the merged model as JSON. `--no-interpolate` is required because interpolated output
 * drops `x-lokal`; it also keeps resolved values out of lokal's hands. `--profile '*'` includes
 * services in inactive profiles. The output is parsed and never printed.
 */
export function readServices(project: string, rootFile: string): Services {
    const args = [...baseArgs(project, rootFile), '--profile', '*', 'config', '--no-interpolate', '--format', 'json'];
    const parsed = JSON.parse(runDocker(args, 'docker compose config')) as { services?: Services };
    return parsed.services ?? {};
}

export function buildContext(service: ServiceInfo): string | undefined {
    if (!service.build) {
        return undefined;
    }
    return typeof service.build === 'string' ? service.build : service.build.context;
}

export function buildableServices(services: Services): string[] {
    return Object.keys(services).filter((name) => services[name]?.build);
}

function dependenciesOf(service: ServiceInfo): string[] {
    const dependsOn = service.depends_on;
    if (!dependsOn) {
        return [];
    }
    return Array.isArray(dependsOn) ? dependsOn : Object.keys(dependsOn);
}

/** The targets plus their transitive dependencies, keeping only services that have a build. */
export function withBuildableDependencies(targets: string[], services: Services): string[] {
    const visited = new Set<string>();
    const visit = (name: string): void => {
        const service = services[name];
        if (!service || visited.has(name)) {
            return;
        }
        visited.add(name);
        dependenciesOf(service).forEach(visit);
    };
    targets.forEach(visit);
    return [...visited].filter((name) => services[name]?.build);
}

/** Names of the services that are active under the given global flags (profiles, env files). */
export function readActiveServiceNames(project: string, rootFile: string, globals: string[]): string[] {
    const args = [...baseArgs(project, rootFile), ...globals, 'config', '--services'];
    return runDocker(args, 'docker compose config').split('\n').filter((name) => name !== '');
}

/**
 * Image names with variables resolved, per service. Services without an `image` get
 * Compose's default name, `<project>-<service>`.
 */
export function readImages(project: string, rootFile: string, globals: string[]): Map<string, string> {
    const args = [...baseArgs(project, rootFile), ...globals, '--profile', '*', 'config', '--format', 'json'];
    const parsed = JSON.parse(runDocker(args, 'docker compose config')) as {
        services?: Record<string, { image?: string }>;
    };
    const images = new Map<string, string>();
    for (const [name, service] of Object.entries(parsed.services ?? {})) {
        images.set(name, service.image ?? `${project}-${name}`);
    }
    return images;
}

export function imageExists(image: string): boolean {
    return spawnSync('docker', ['image', 'inspect', image], { stdio: 'ignore' }).status === 0;
}
