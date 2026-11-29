import { spawn, type ChildProcess } from 'node:child_process';
import { constants } from 'node:os';
import { LokalError } from '../errors.ts';

const FORWARDED_SIGNALS = ['SIGTERM', 'SIGHUP'] as const;
const DEFAULT_SIGNAL_NUMBER = 15;

/**
 * Forwards termination signals to the child. SIGINT is only swallowed: the terminal already
 * delivers Ctrl-C to the whole foreground process group, so the child receives it directly.
 * Returns a function that removes the handlers.
 */
function installSignalHandlers(child: ChildProcess): () => void {
    const swallowInterrupt = (): void => {};
    process.on('SIGINT', swallowInterrupt);
    const forwarders = FORWARDED_SIGNALS.map((signal) => {
        const forward = (): void => {
            child.kill(signal);
        };
        process.on(signal, forward);
        return { signal, forward };
    });
    return () => {
        process.off('SIGINT', swallowInterrupt);
        for (const { signal, forward } of forwarders) {
            process.off(signal, forward);
        }
    };
}

function exitCodeOf(code: number | null, signal: NodeJS.Signals | null): number {
    if (code !== null) {
        return code;
    }
    const signalNumber = signal ? constants.signals[signal] : undefined;
    return 128 + (signalNumber ?? DEFAULT_SIGNAL_NUMBER);
}

/** Runs a command with inherited stdio and resolves to its exit code. */
export function runInherited(argv: string[]): Promise<number> {
    const [command, ...args] = argv;
    return new Promise((resolve, reject) => {
        const child = spawn(command!, args, { stdio: 'inherit' });
        const removeHandlers = installSignalHandlers(child);
        child.on('error', (error: NodeJS.ErrnoException) => {
            removeHandlers();
            const notFound = error.code === 'ENOENT';
            reject(notFound ? new LokalError(`command not found: ${command}`) : error);
        });
        child.on('exit', (code, signal) => {
            removeHandlers();
            resolve(exitCodeOf(code, signal));
        });
    });
}
