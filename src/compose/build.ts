import { collectHooks, runHooks } from '../hooks/run.ts';
import { extractLokalFlags, resolveTargets, UP_FLAGS_WITH_VALUE } from './args.ts';
import {
    imageExists,
    readActiveServiceNames,
    readImages,
    readServices,
    type Services,
    withBuildableDependencies,
} from './config.ts';
import { type ComposeContext, runCompose } from './context.ts';

function runPreBuildHooks(context: ComposeContext, services: Services, serviceNames: string[]): void {
    runHooks(collectHooks(services, serviceNames, 'pre_build'), context.project.name);
}

/** `lokal compose build`: run `pre_build` hooks for the targets, then `docker compose build`. */
export async function composeBuild(context: ComposeContext, args: string[]): Promise<number> {
    const { project, rootFile, globals } = context;
    const flags = extractLokalFlags(args);
    const services = readServices(project.name, rootFile);
    const activeBuildable = readActiveServiceNames(project.name, rootFile, globals).filter((name) => {
        return services[name]?.build;
    });
    const { targets, passthrough } = resolveTargets(flags.rest, Object.keys(services), activeBuildable);
    if (!flags.skipHooks) {
        runPreBuildHooks(context, services, targets);
    }
    return runCompose(context, ['build', ...passthrough, ...targets]);
}

/**
 * The services `docker compose up` is about to build: those it will start (the named ones, or all
 * active ones) plus buildable dependencies. With --build that is all of them; otherwise only
 * services whose image does not exist yet.
 */
function servicesUpWillBuild(context: ComposeContext, services: Services, args: string[]): string[] {
    const { project, rootFile, globals } = context;
    const active = readActiveServiceNames(project.name, rootFile, globals);
    const { targets } = resolveTargets(args, Object.keys(services), active, UP_FLAGS_WITH_VALUE);
    const candidates = withBuildableDependencies(targets, services);
    if (args.includes('--build')) {
        return candidates;
    }
    const images = readImages(project.name, rootFile, globals);
    return candidates.filter((name) => {
        const image = images.get(name);
        return image === undefined || !imageExists(image);
    });
}

/** `lokal compose up`: run `pre_build` hooks for whatever is about to be built, then pass through. */
export async function composeUp(context: ComposeContext, args: string[]): Promise<number> {
    const flags = extractLokalFlags(args);
    const buildsNothing = flags.rest.includes('--no-build');
    if (!flags.skipHooks && !buildsNothing) {
        const services = readServices(context.project.name, context.rootFile);
        runPreBuildHooks(context, services, servicesUpWillBuild(context, services, flags.rest));
    }
    return runCompose(context, ['up', ...flags.rest]);
}

/** Any other subcommand goes straight to docker compose. */
export function composePassthrough(context: ComposeContext, args: string[]): Promise<number> {
    return runCompose(context, args);
}
