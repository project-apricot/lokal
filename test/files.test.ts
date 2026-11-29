import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { findComposeFile, findFiles, LOCAL_OVERRIDE_FILE_NAMES, OVERRIDE_FILE_NAMES } from '../src/compose/files.ts';
import { makeTempDir, writeFile } from './helpers.ts';

test('base file: prefers compose.yaml, then compose.yml, then the docker-compose names', () => {
    const dir = makeTempDir();
    assert.equal(findComposeFile(dir), undefined);

    const legacyYml = writeFile(join(dir, 'docker-compose.yml'));
    assert.equal(findComposeFile(dir), legacyYml);

    const legacyYaml = writeFile(join(dir, 'docker-compose.yaml'));
    assert.equal(findComposeFile(dir), legacyYaml);

    const composeYml = writeFile(join(dir, 'compose.yml'));
    assert.equal(findComposeFile(dir), composeYml);

    const composeYaml = writeFile(join(dir, 'compose.yaml'));
    assert.equal(findComposeFile(dir), composeYaml);
});

test('an explicit file name replaces the defaults', () => {
    const dir = makeTempDir();
    writeFile(join(dir, 'compose.yaml'));

    assert.equal(findComposeFile(dir, 'stack.yaml'), undefined);
    const custom = writeFile(join(dir, 'stack.yaml'));
    assert.equal(findComposeFile(dir, 'stack.yaml'), custom);
});

test('override names follow Docker Compose: .yml before .yaml, compose before docker-compose', () => {
    assert.deepEqual(OVERRIDE_FILE_NAMES, [
        'compose.override.yml',
        'compose.override.yaml',
        'docker-compose.override.yml',
        'docker-compose.override.yaml',
    ]);
    assert.deepEqual(LOCAL_OVERRIDE_FILE_NAMES, [
        'compose.override.local.yml',
        'compose.override.local.yaml',
        'docker-compose.override.local.yml',
        'docker-compose.override.local.yaml',
    ]);
});

test('findFiles returns every existing file in the given order', () => {
    const dir = makeTempDir();
    const yaml = writeFile(join(dir, 'compose.override.yaml'));
    const dockerYml = writeFile(join(dir, 'docker-compose.override.yml'));

    assert.deepEqual(findFiles(dir, OVERRIDE_FILE_NAMES), [yaml, dockerYml]);
});
