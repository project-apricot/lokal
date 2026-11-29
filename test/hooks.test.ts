import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { withBuildableDependencies } from '../src/compose/config.ts';
import { LokalError } from '../src/errors.ts';
import { parseHooks } from '../src/hooks/parse.ts';
import { collectHooks, runHooks } from '../src/hooks/run.ts';
import { makeTempDir, writeFile } from './helpers.ts';

test('a missing hook is an empty list', () => {
    assert.deepEqual(parseHooks('api', 'pre_build', undefined), []);
});

test('command may be a list or a string; environment may be a map or a list', () => {
    const hooks = parseHooks('api', 'pre_build', [
        { command: ['node', 'a.mjs'], environment: { MODE: 'dev', RETRIES: 3, UNSET: null } },
        { command: 'sh -c "echo hi"', environment: ['A=1', 'B=x=y'] },
        { command: ['true'] },
    ]);

    assert.deepEqual(hooks, [
        { command: ['node', 'a.mjs'], environment: { MODE: 'dev', RETRIES: '3' } },
        { command: ['sh', '-c', 'echo hi'], environment: { A: '1', B: 'x=y' } },
        { command: ['true'], environment: {} },
    ]);
});

test('malformed hooks name the service, hook and index', () => {
    assert.throws(() => parseHooks('api', 'pre_build', 'node a.mjs'), /api: x-lokal\.hooks\.pre_build must be a list/);
    assert.throws(() => parseHooks('api', 'pre_build', [{}]), /pre_build\[0\]\.command is required/);
    assert.throws(() => parseHooks('api', 'pre_build', [{ command: [] }]), /command is required/);
    assert.throws(() => parseHooks('api', 'pre_build', [{ command: 1 }]), /string or a list/);
    assert.throws(() => parseHooks('api', 'pre_build', [{ command: ['x'], environment: ['NOEQUALS'] }]), /KEY=value/);
    assert.throws(() => parseHooks('api', 'pre_build', ['x']), LokalError);
});

test('collecting dedupes identical hooks of one app and requires a build section', () => {
    const entry = { command: ['make'] };
    const shared = { build: { context: '/app' }, 'x-lokal': { hooks: { pre_build: [entry] } } };
    const services = { a: shared, b: shared, c: { build: { context: '/other' } } };

    const hooks = collectHooks(services, ['a', 'b', 'c'], 'pre_build');

    assert.equal(hooks.length, 1);
    assert.equal(hooks[0]?.cwd, '/app');
    assert.throws(
        () => collectHooks({ a: { 'x-lokal': { hooks: { pre_build: [entry] } } } }, ['a'], 'pre_build'),
        /requires a build section/,
    );
});

test('a hook runs in the app root with its environment, in list order', () => {
    const app = makeTempDir();
    const output = join(app, 'out.txt');
    // Records: cwd | MODE | LOKAL_PROJECT | LOKAL_SERVICE | script
    const append = `require('node:fs').appendFileSync('out.txt', [process.cwd(), process.env.MODE, process.env.LOKAL_PROJECT, process.env.LOKAL_SERVICE, process.argv[1]].join('|') + '\\n')`;
    writeFile(join(app, 'rec.cjs'), append);
    const service = {
        build: { context: app },
        'x-lokal': {
            hooks: {
                pre_build: [
                    { command: ['node', 'rec.cjs', 'first'], environment: { MODE: 'dev' } },
                    { command: 'node rec.cjs second', environment: { MODE: 'prod' } },
                ],
            },
        },
    };

    runHooks(collectHooks({ api: service }, ['api'], 'pre_build'), 'demo');

    const lines = readFileSync(output, 'utf8').trim().split('\n');
    assert.equal(lines.length, 2);
    assert.match(lines[0] ?? '', /\|dev\|demo\|api\|.*rec\.cjs$/);
    assert.match(lines[1] ?? '', /\|prod\|demo\|api\|.*rec\.cjs$/);
});

test('a failing hook stops the rest, and a missing executable is reported', () => {
    const app = makeTempDir();
    const marker = join(app, 'ran');
    const failing = { service: 's', cwd: app, command: ['node', '-e', 'process.exit(3)'], environment: {} };
    const after = { service: 's', cwd: app, command: ['node', '-e', `require('fs').writeFileSync('${marker}','')`], environment: {} };
    const missing = { service: 's', cwd: app, command: ['definitely-not-a-command-xyz'], environment: {} };

    assert.throws(() => runHooks([failing, after], 'demo'), /failed \(exit 3\)/);
    assert.throws(() => readFileSync(marker), /ENOENT/);
    assert.throws(() => runHooks([missing], 'demo'), /not found on PATH/);
});

test('dependencies of a target are included only when they have a build', () => {
    const services = {
        a: { build: '.', depends_on: { b: {} } },
        b: { depends_on: ['c'] },
        c: { build: '.' },
        d: { build: '.' },
    };

    assert.deepEqual(withBuildableDependencies(['a'], services).sort(), ['a', 'c']);
});

test('entries without an id are only concatenated', () => {
    const hooks = parseHooks('api', 'pre_build', [
        { command: ['a'] },
        { command: ['a'], environment: { X: '1' } },
    ]);

    assert.deepEqual(hooks, [
        { command: ['a'], environment: {} },
        { command: ['a'], environment: { X: '1' } },
    ]);
});

test('entries with the same id merge: command replaced, environment merged per key', () => {
    const hooks = parseHooks('api', 'pre_build', [
        { id: 'pack', command: ['node', 'pack.mjs', '--fast'], environment: { MODE: 'dev', TARGET: 'x86' } },
        { id: 'seed', command: ['seed'] },
        { id: 'pack', command: ['node', 'pack.mjs', '--slow'], environment: { MODE: 'prod' } },
    ]);

    assert.deepEqual(hooks, [
        { command: ['node', 'pack.mjs', '--slow'], environment: { MODE: 'prod', TARGET: 'x86' } },
        { command: ['seed'], environment: {} },
    ]);
});

test('an override can change only the environment, and null unsets a variable', () => {
    const hooks = parseHooks('api', 'pre_build', [
        { id: 'pack', command: 'make', environment: { A: '1', B: '2' } },
        { id: 'pack', environment: { A: '9', B: null } },
    ]);

    assert.deepEqual(hooks, [{ command: ['make'], environment: { A: '9' } }]);
});

test('later entries with the same id keep merging, in the position of the first', () => {
    const hooks = parseHooks('api', 'pre_build', [
        { id: 'one', command: ['1'], environment: { K: 'a' } },
        { id: 'two', command: ['2'] },
        { id: 'one', environment: { L: 'b' } },
        { id: 'one', command: ['1b'] },
    ]);

    assert.deepEqual(hooks, [
        { command: ['1b'], environment: { K: 'a', L: 'b' } },
        { command: ['2'], environment: {} },
    ]);
});

test('an id without any command is an error, and ids must be non-empty strings', () => {
    assert.throws(() => parseHooks('api', 'pre_build', [{ id: 'orphan', environment: { A: '1' } }]), /pre_build\[0\]\.command is required/);
    assert.throws(() => parseHooks('api', 'pre_build', [{ id: '', command: ['x'] }]), /\.id must be a non-empty string/);
    assert.throws(() => parseHooks('api', 'pre_build', [{ id: 3, command: ['x'] }]), /\.id must be a non-empty string/);
});
