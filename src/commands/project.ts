import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Command } from 'commander';
import { LokalError } from '../errors.ts';
import { readGlobalConfig, writeGlobalConfig } from '../home.ts';
import { loadProject } from '../project/load.ts';
import { LOKAL_FILE } from '../project/schema.ts';

function addProject(dir: string): void {
    const absolute = resolve(dir);
    if (!existsSync(join(absolute, LOKAL_FILE))) {
        throw new LokalError(`${absolute} has no ${LOKAL_FILE}`);
    }
    const project = loadProject(absolute);
    const config = readGlobalConfig();
    config.projects[project.name] = absolute;
    if (!config.default) {
        config.default = project.name;
    }
    writeGlobalConfig(config);
    const marker = config.default === project.name ? ' (default)' : '';
    console.log(`Registered ${project.name} -> ${absolute}${marker}`);
}

function listProjects(): void {
    const config = readGlobalConfig();
    const names = Object.keys(config.projects);
    if (names.length === 0) {
        console.log('No projects registered.');
        return;
    }
    for (const name of names) {
        const marker = config.default === name ? '*' : ' ';
        console.log(`${marker} ${name}\t${config.projects[name]}`);
    }
}

function useProject(name: string): void {
    const config = readGlobalConfig();
    if (!config.projects[name]) {
        throw new LokalError(`unknown project "${name}"`);
    }
    config.default = name;
    writeGlobalConfig(config);
    console.log(`Default project: ${name}`);
}

function removeProject(name: string): void {
    const config = readGlobalConfig();
    if (!config.projects[name]) {
        throw new LokalError(`unknown project "${name}"`);
    }
    delete config.projects[name];
    if (config.default === name) {
        const next = Object.keys(config.projects)[0];
        if (next) {
            config.default = next;
        } else {
            delete config.default;
        }
    }
    writeGlobalConfig(config);
    console.log(`Removed ${name}`);
}

export function registerProjectCommands(program: Command): void {
    const project = program.command('project').description('Manage registered projects');
    project
        .command('add <dir>')
        .description('Register a project directory (containing lokal.yaml)')
        .action(addProject);
    project.command('list').description('List registered projects').action(listProjects);
    project.command('use <name>').description('Set the default project').action(useProject);
    project.command('remove <name>').description('Unregister a project').action(removeProject);
}
