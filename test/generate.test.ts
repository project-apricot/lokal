import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { buildRootModel } from '../src/compose/generate.ts';
import { loadProject } from '../src/project/load.ts';
import { makeFixture, writeFile } from './helpers.ts';

test('includes present apps, skips the rest and warns; generates no network of its own', () => {
    const { root, dir, home } = makeFixture();
    const project = loadProject(dir, home);

    const { model, warnings } = buildRootModel(project, () => true);

    assert.deepEqual(model, { include: [{ path: join(root, 'apps/a/compose.yaml') }] });
    assert.equal(warnings.length, 2);
    assert.match(warnings.join('\n'), /b: not found.*clone https:\/\/x\/b\.git/);
    assert.match(warnings.join('\n'), /c: no compose file.*looked for compose\.yaml/);
});

test('an app is included as base, Compose override and local override, in that order', () => {
    const { root, dir, home } = makeFixture();
    const override = writeFile(join(root, 'apps/a/compose.override.yaml'), 'services: {}\n');
    const local = writeFile(join(root, 'apps/a/compose.override.local.yaml'), 'services: {}\n');

    const { model, warnings } = buildRootModel(loadProject(dir, home), () => true);

    assert.deepEqual(model.include[0]?.path, [join(root, 'apps/a/compose.yaml'), override, local]);
    assert.deepEqual(warnings.filter((warning) => warning.includes('gitignored')), []);
});

test('warns when the local override is not gitignored, but not when git is unavailable', () => {
    const { root, dir, home } = makeFixture();
    writeFile(join(root, 'apps/a/compose.override.local.yaml'), 'services: {}\n');
    const project = loadProject(dir, home);

    const notIgnored = buildRootModel(project, () => false).warnings.join('\n');
    const notAGitRepo = buildRootModel(project, () => undefined).warnings.join('\n');

    assert.match(notIgnored, /a: compose\.override\.local\.yaml is not gitignored/);
    assert.doesNotMatch(notAGitRepo, /not gitignored/);
});

test('compose and override files may use the legacy names and the .yml extension', () => {
    const { root, dir, home } = makeFixture();
    const app = join(root, 'apps/y');
    writeFile(join(dir, 'lokal.yaml'), 'name: demo\napps:\n  y: { path: apps/y }\n');
    const compose = writeFile(join(app, 'docker-compose.yml'), 'services: {}\n');
    const override = writeFile(join(app, 'docker-compose.override.yml'), 'services: {}\n');
    const local = writeFile(join(app, 'compose.override.local.yml'), 'services: {}\n');

    const { model } = buildRootModel(loadProject(dir, home), () => true);

    assert.deepEqual(model.include, [{ path: [compose, override, local] }]);
});

test('the project compose file is included first and is layered the same way', () => {
    const { root, dir, home } = makeFixture();
    const projectCompose = writeFile(join(dir, 'compose.yaml'), 'networks:\n  default:\n    name: demo\n');
    const projectOverride = writeFile(join(dir, 'compose.override.yaml'), 'services: {}\n');

    const { model } = buildRootModel(loadProject(dir, home), () => true);

    assert.deepEqual(model.include, [
        { path: [projectCompose, projectOverride] },
        { path: join(root, 'apps/a/compose.yaml') },
    ]);
});
