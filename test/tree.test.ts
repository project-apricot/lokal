import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { buildAppsTree } from '../src/commands/apps.ts';
import { loadProject } from '../src/project/load.ts';
import { renderTree } from '../src/tree.ts';
import { makeFixture, writeFile } from './helpers.ts';

test('renders nested nodes with box-drawing branches', () => {
    const lines = renderTree({
        label: 'root',
        children: [
            { label: 'a', children: [{ label: 'a1', children: [] }, { label: 'a2', children: [] }] },
            { label: 'b', children: [{ label: 'b1', children: [] }] },
        ],
    });

    assert.deepEqual(lines, ['root', '├─ a', '│  ├─ a1', '│  └─ a2', '└─ b', '   └─ b1']);
});

test('the apps tree lists each app with its compose files in merge order', () => {
    const { root, dir, home } = makeFixture();
    writeFile(join(dir, 'compose.yaml'));
    writeFile(join(root, 'apps/a/compose.override.yaml'));
    writeFile(join(root, 'apps/a/compose.override.local.yml'));

    const lines = renderTree(buildAppsTree(loadProject(dir, home)));

    assert.deepEqual(lines, [
        `demo  ${dir}`,
        '├─ project files',
        '│  └─ compose.yaml',
        `├─ a  ${join(root, 'apps/a')}`,
        '│  ├─ compose.yaml',
        '│  ├─ compose.override.yaml',
        '│  └─ compose.override.local.yml',
        `├─ b  ${join(root, 'apps/b')}`,
        '│  └─ not found (clone https://x/b.git)',
        `└─ c  ${join(root, 'apps/c')}`,
        '   └─ no compose file',
    ]);
});
