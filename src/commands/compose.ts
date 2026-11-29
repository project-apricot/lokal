import type { Command } from 'commander';
import { splitComposeArgs } from '../compose/args.ts';
import { composeBuild, composePassthrough, composeUp } from '../compose/build.ts';
import type { ComposeContext } from '../compose/context.ts';
import { writeRoot } from '../compose/generate.ts';
import type { ContextProvider } from '../context.ts';

async function runComposeCommand(getContext: ContextProvider, args: string[]): Promise<number> {
    const { project, paths } = getContext();
    const { file, warnings } = writeRoot(project, paths);
    for (const warning of warnings) {
        console.error(`lokal: warning: ${warning}`);
    }

    const { globals, subcommand, rest } = splitComposeArgs(args);
    const context: ComposeContext = { project, paths, rootFile: file, globals };
    switch (subcommand) {
        case 'build':
            return composeBuild(context, rest);
        case 'up':
            return composeUp(context, rest);
        case undefined:
            return composePassthrough(context, []);
        default:
            return composePassthrough(context, [subcommand, ...rest]);
    }
}

export function registerComposeCommand(program: Command, getContext: ContextProvider): void {
    program
        .command('compose')
        .description('Run docker compose for the project (build and up run pre_build hooks)')
        .allowUnknownOption()
        .allowExcessArguments()
        .helpOption(false)
        .argument('[args...]')
        .action(async (args: string[]) => {
            process.exitCode = await runComposeCommand(getContext, args);
        });
}
