import type { ProjectPaths } from '../home.ts';
import type { Project } from '../project/load.ts';
import { baseArgs } from './config.ts';
import { runInherited } from './run.ts';

/** Everything needed to run docker compose against one project. */
export interface ComposeContext {
    project: Project;
    paths: ProjectPaths;
    /** The generated root compose file. */
    rootFile: string;
    /** Compose global flags given before the subcommand, e.g. `--profile ui`. */
    globals: string[];
}

export function runCompose(context: ComposeContext, args: string[]): Promise<number> {
    const { project, rootFile, globals } = context;
    return runInherited(['docker', ...baseArgs(project.name, rootFile), ...globals, ...args]);
}
