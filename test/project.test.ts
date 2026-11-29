import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { LokalError } from '../src/errors.ts';
import { projectPaths, writePrivate } from '../src/home.ts';
import { loadProject } from '../src/project/load.ts';
import { resolveProjectDir } from '../src/project/resolve.ts';
import { validateLokalFile } from '../src/project/schema.ts';
import { makeFixture, makeTempDir, writeFile } from './helpers.ts';

test('validation rejects malformed project files', () => {
    assert.throws(() => validateLokalFile({ name: 'Bad Name', apps: {} }), LokalError);
    assert.throws(() => validateLokalFile({ name: 'ok', apps: { a: {} } }), /apps\.a\.path/);
    assert.throws(() => validateLokalFile({ name: 'ok' }), /apps/);
    assert.throws(() => validateLokalFile({ name: 'ok', apps: {}, compose: { file: 1 } }), /compose\.file/);
});

test('validation accepts a minimal project file', () => {
    validateLokalFile({ name: 'ok', apps: { a: { path: 'x' } } });
});

test('app paths resolve against the workspace, and user config can override them', () => {
    const { root, dir, home } = makeFixture();
    assert.equal(loadProject(dir, home).apps[0]?.path, join(root, 'apps/a'));

    writePrivate(projectPaths('demo', home).config, 'apps:\n  a: { path: /elsewhere/a }\n');
    const app = loadProject(dir, home).apps[0];

    assert.equal(app?.path, '/elsewhere/a');
    assert.equal(app?.present, false);
});

test('project resolution order', () => {
    const { root, dir } = makeFixture();
    const otherDir = join(root, 'other');
    writeFile(join(otherDir, 'lokal.yaml'), 'name: other\napps: { z: { path: apps/z } }\n');
    writeFile(join(root, 'apps/z/compose.yaml'));
    const global = { projects: { demo: dir, other: otherDir }, default: 'demo' };
    const elsewhere = makeTempDir();

    const fromDefault = resolveProjectDir({ cwd: elsewhere, global, env: {} });
    const fromOwningApp = resolveProjectDir({ cwd: join(root, 'apps/z'), global, env: {} });
    const fromWalkingUp = resolveProjectDir({ cwd: otherDir, global, env: {} });
    const fromEnv = resolveProjectDir({ cwd: otherDir, global, env: { LOKAL_PROJECT: 'demo' } });
    const fromFlagName = resolveProjectDir({
        flag: 'other',
        cwd: elsewhere,
        global,
        env: { LOKAL_PROJECT: 'demo' },
    });
    const fromFlagPath = resolveProjectDir({ flag: dir, cwd: elsewhere, global: { projects: {} }, env: {} });

    assert.equal(fromDefault, dir);
    assert.equal(fromOwningApp, otherDir);
    assert.equal(fromWalkingUp, otherDir);
    assert.equal(fromEnv, dir);
    assert.equal(fromFlagName, otherDir);
    assert.equal(fromFlagPath, dir);
});

test('resolution fails clearly when nothing matches', () => {
    const elsewhere = makeTempDir();
    const empty = { projects: {} };

    assert.throws(() => resolveProjectDir({ cwd: elsewhere, global: empty, env: {} }), /No project found/);
    assert.throws(() => resolveProjectDir({ flag: 'nope', cwd: elsewhere, global: empty, env: {} }), LokalError);
});

test('a YAML syntax error is reported as a LokalError naming the file', () => {
    const { dir, home } = makeFixture();
    writeFile(join(dir, 'lokal.yaml'), 'name: demo\napps: [unclosed\n');

    assert.throws(() => loadProject(dir, home), (error: Error) => {
        return error instanceof LokalError && error.message.includes(join(dir, 'lokal.yaml'));
    });
});
