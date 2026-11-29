import { basename } from 'node:path';
import type { Command } from 'commander';
import { findLayerCandidates } from '../compose/layers.ts';
import type { ContextProvider } from '../context.ts';
import type { Project, ResolvedApp } from '../project/load.ts';
import { renderTree, type TreeNode } from '../tree.ts';

function leaf(label: string): TreeNode {
    return { label, children: [] };
}

/** The compose files that make up a directory, in the order they are merged. */
function layerFiles(dir: string, explicitName: string | undefined): TreeNode[] {
    const { bases, overrides, locals } = findLayerCandidates(dir, explicitName);
    return [bases[0], overrides[0], locals[0]]
        .filter((file): file is string => file !== undefined)
        .map((file) => leaf(basename(file)));
}

function appChildren(app: ResolvedApp, composeFileName: string | undefined): TreeNode[] {
    if (!app.present) {
        const hint = app.repo ? ` (clone ${app.repo})` : '';
        return [leaf(`not found${hint}`)];
    }
    const files = layerFiles(app.path, composeFileName);
    return files.length > 0 ? files : [leaf('no compose file')];
}

export function buildAppsTree(project: Project): TreeNode {
    const children: TreeNode[] = [];
    if (project.projectComposeFile) {
        children.push({ label: 'project files', children: layerFiles(project.dir, undefined) });
    }
    for (const app of project.apps) {
        children.push({
            label: `${app.name}  ${app.path}`,
            children: appChildren(app, project.composeFileName),
        });
    }
    return { label: `${project.name}  ${project.dir}`, children };
}

export function registerAppsCommand(program: Command, getContext: ContextProvider): void {
    program
        .command('apps')
        .description('Show the apps of the current project and the compose files each one uses')
        .action(() => {
            const { project } = getContext();
            for (const line of renderTree(buildAppsTree(project))) {
                console.log(line);
            }
        });
}
