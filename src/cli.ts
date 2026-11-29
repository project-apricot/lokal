#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { Command } from 'commander';
import { registerAppsCommand } from './commands/apps.ts';
import { registerComposeCommand } from './commands/compose.ts';
import { registerProjectCommands } from './commands/project.ts';
import { type ContextProvider, loadContext } from './context.ts';
import { LokalError } from './errors.ts';

/** The version npm wrote into package.json at publish time (next to src/ and dist/). */
function readVersion(): string {
    const packageFile = new URL('../package.json', import.meta.url);
    return (JSON.parse(readFileSync(packageFile, 'utf8')) as { version: string }).version;
}

const program = new Command('lokal')
    .version(readVersion(), '-V, --version')
    .description('Orchestrate multi-repo projects locally with Docker Compose')
    .option('--project <name|path>', 'project to use (a registered name, or a directory containing lokal.yaml)');

const getContext: ContextProvider = () => loadContext(program.opts<{ project?: string }>().project);

registerProjectCommands(program);
registerAppsCommand(program, getContext);
registerComposeCommand(program, getContext);
program.enablePositionalOptions();

try {
    await program.parseAsync();
} catch (error) {
    if (!(error instanceof LokalError)) {
        throw error;
    }
    console.error(`lokal: ${error.message}`);
    process.exitCode = 1;
}
