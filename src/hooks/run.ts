import { spawnSync } from 'node:child_process';
import { buildContext, type Services } from '../compose/config.ts';
import { LokalError } from '../errors.ts';
import { type HookName, type HookSpec, parseHooks } from './parse.ts';

export interface Hook extends HookSpec {
    service: string;
    /** The service's build context (the app root): where the hook runs. */
    cwd: string;
}

/**
 * The hooks of the given services, in service order then list order.
 * Identical hooks of services sharing one app run once.
 */
export function collectHooks(services: Services, serviceNames: string[], name: HookName): Hook[] {
    const seen = new Set<string>();
    const hooks: Hook[] = [];
    for (const serviceName of serviceNames) {
        const service = services[serviceName];
        const specs = parseHooks(serviceName, name, service?.['x-lokal']?.hooks?.[name]);
        if (!service || specs.length === 0) {
            continue;
        }
        const cwd = buildContext(service);
        if (!cwd) {
            throw new LokalError(`${serviceName}: x-lokal.hooks.${name} requires a build section`);
        }
        for (const spec of specs) {
            const key = JSON.stringify([cwd, spec.command, spec.environment]);
            if (!seen.has(key)) {
                seen.add(key);
                hooks.push({ ...spec, service: serviceName, cwd });
            }
        }
    }
    return hooks;
}

function runHook(hook: Hook, project: string): void {
    const [executable, ...args] = hook.command;
    process.stderr.write(`lokal: ${hook.service}: ${hook.command.join(' ')}\n`);
    const result = spawnSync(executable!, args, {
        cwd: hook.cwd,
        stdio: 'inherit',
        env: { ...process.env, ...hook.environment, LOKAL_PROJECT: project, LOKAL_SERVICE: hook.service },
    });
    if (result.error) {
        const notFound = (result.error as NodeJS.ErrnoException).code === 'ENOENT';
        const reason = notFound ? `"${executable}" not found on PATH` : result.error.message;
        throw new LokalError(`${hook.service}: hook failed to start: ${reason}`);
    }
    if (result.status !== 0) {
        const outcome = result.status ?? result.signal;
        throw new LokalError(`${hook.service}: hook "${hook.command.join(' ')}" failed (exit ${outcome})`);
    }
}

/** Runs hooks one after another with inherited stdio, stopping at the first failure. */
export function runHooks(hooks: Hook[], project: string): void {
    for (const hook of hooks) {
        runHook(hook, project);
    }
}
