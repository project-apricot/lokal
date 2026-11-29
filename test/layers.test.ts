import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { resolveLayers } from '../src/compose/layers.ts';
import { makeTempDir, writeFile } from './helpers.ts';

const ignored = (): boolean => true;

test('no base file means no layers, even if override files exist', () => {
    const dir = makeTempDir();
    writeFile(join(dir, 'compose.override.yaml'));

    assert.deepEqual(resolveLayers(dir, 'app', undefined, ignored), { paths: [], warnings: [] });
});

test('layers are base, then the Compose override, then the local override', () => {
    const dir = makeTempDir();
    const base = writeFile(join(dir, 'compose.yaml'));
    const override = writeFile(join(dir, 'compose.override.yaml'));
    const local = writeFile(join(dir, 'compose.override.local.yaml'));

    const { paths, warnings } = resolveLayers(dir, 'app', undefined, ignored);

    assert.deepEqual(paths, [base, override, local]);
    assert.deepEqual(warnings, []);
});

test('override lookup is independent of the base file family, like Docker', () => {
    const dir = makeTempDir();
    const base = writeFile(join(dir, 'compose.yaml'));
    const override = writeFile(join(dir, 'docker-compose.override.yml'));
    const local = writeFile(join(dir, 'docker-compose.override.local.yml'));

    assert.deepEqual(resolveLayers(dir, 'app', undefined, ignored).paths, [base, override, local]);
});

test('with several candidates the first in Docker order wins, and lokal warns', () => {
    const dir = makeTempDir();
    const base = writeFile(join(dir, 'compose.yaml'));
    writeFile(join(dir, 'compose.yml'));
    const overrideYml = writeFile(join(dir, 'compose.override.yml'));
    writeFile(join(dir, 'compose.override.yaml'));

    const { paths, warnings } = resolveLayers(dir, 'app', undefined, ignored);

    assert.deepEqual(paths, [base, overrideYml]);
    assert.equal(warnings.length, 2);
    assert.match(warnings[0] ?? '', /app: found multiple compose files \(compose\.yaml, compose\.yml\); using compose\.yaml/);
    assert.match(warnings[1] ?? '', /found multiple override files .*using compose\.override\.yml/);
});

test('an explicit base name is used alone', () => {
    const dir = makeTempDir();
    writeFile(join(dir, 'compose.yaml'));
    const custom = writeFile(join(dir, 'stack.yaml'));

    assert.deepEqual(resolveLayers(dir, 'app', 'stack.yaml', ignored).paths, [custom]);
});

test('a local override that git does not ignore is warned about; the Compose override is not checked', () => {
    const dir = makeTempDir();
    writeFile(join(dir, 'compose.yaml'));
    writeFile(join(dir, 'compose.override.yaml'));
    writeFile(join(dir, 'compose.override.local.yml'));
    const checked: string[] = [];
    const notIgnored = (file: string): boolean => {
        checked.push(file);
        return false;
    };

    const { warnings } = resolveLayers(dir, 'app', undefined, notIgnored);

    assert.deepEqual(warnings, ['app: compose.override.local.yml is not gitignored; add it to .gitignore to avoid committing it']);
    assert.deepEqual(checked, [join(dir, 'compose.override.local.yml')]);
    assert.deepEqual(resolveLayers(dir, 'app', undefined, () => undefined).warnings, []);
});
