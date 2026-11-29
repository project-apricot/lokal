import { type ProjectPaths, projectPaths, readGlobalConfig } from './home.ts';
import { loadProject, type Project } from './project/load.ts';
import { resolveProjectDir } from './project/resolve.ts';

/** The resolved project for the current invocation. */
export interface ProjectContext {
    project: Project;
    paths: ProjectPaths;
}

/** Resolved lazily, so commands that need no project (e.g. `project add`) never fail on it. */
export type ContextProvider = () => ProjectContext;

export function loadContext(projectFlag: string | undefined): ProjectContext {
    const dir = resolveProjectDir({
        flag: projectFlag,
        cwd: process.cwd(),
        global: readGlobalConfig(),
    });
    const project = loadProject(dir);
    return { project, paths: projectPaths(project.name) };
}
