import { spawnSync } from 'node:child_process';
import { dirname } from 'node:path';

/** Tells whether git ignores the file; undefined when the file is not in a git checkout. */
export type IgnoreChecker = (file: string) => boolean | undefined;

const GIT_NOT_IGNORED = 1;

export const isGitIgnored: IgnoreChecker = (file) => {
    const result = spawnSync('git', ['check-ignore', '-q', file], { cwd: dirname(file) });
    if (result.status === 0) {
        return true;
    }
    return result.status === GIT_NOT_IGNORED ? false : undefined;
};
