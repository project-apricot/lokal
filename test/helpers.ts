import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

export function makeTempDir(): string {
    return mkdtempSync(join(tmpdir(), 'lokal-test-'));
}

export function writeFile(file: string, content = ''): string {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
    return file;
}

export interface Fixture {
    root: string;
    /** The project directory: <root>/proj. */
    dir: string;
    /** An isolated LOKAL_HOME. */
    home: string;
}

/** Project "demo" with app a (has compose), b (not cloned) and c (cloned, no compose file). */
export function makeFixture(): Fixture {
    const root = makeTempDir();
    const dir = join(root, 'proj');
    writeFile(
        join(dir, 'lokal.yaml'),
        [
            'name: demo',
            'apps:',
            '  a: { path: apps/a }',
            '  b: { path: apps/b, repo: https://x/b.git }',
            '  c: { path: apps/c }',
            '',
        ].join('\n'),
    );
    writeFile(join(root, 'apps/a/compose.yaml'), 'services: {}\n');
    writeFile(join(root, 'apps/c/readme'), 'no compose file here');
    return { root, dir, home: join(root, 'home') };
}
