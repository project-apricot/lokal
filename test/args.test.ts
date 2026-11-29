import assert from 'node:assert/strict';
import { test } from 'node:test';
import { extractLokalFlags, resolveTargets, splitComposeArgs } from '../src/compose/args.ts';
import { LokalError } from '../src/errors.ts';

test('splits compose global flags from the subcommand', () => {
    const split = splitComposeArgs(['--profile', 'ui', '--ansi=never', 'up', '-d', 'x']);

    assert.deepEqual(split, {
        globals: ['--profile', 'ui', '--ansi=never'],
        subcommand: 'up',
        rest: ['-d', 'x'],
    });
    assert.equal(splitComposeArgs([]).subcommand, undefined);
});

test('rejects flags that lokal owns', () => {
    for (const flag of ['-f', '-p', '--project-name=x', '-fx.yaml']) {
        assert.throws(() => splitComposeArgs([flag, 'up']), LokalError);
    }
});

test('a global flag without a value is an error', () => {
    assert.throws(() => splitComposeArgs(['--profile']), /requires a value/);
});

test('--skip-hooks is extracted and the rest keeps its order', () => {
    assert.deepEqual(extractLokalFlags(['a', '--skip-hooks', '--no-cache']), { skipHooks: true, rest: ['a', '--no-cache'] });
    assert.deepEqual(extractLokalFlags(['a']), { skipHooks: false, rest: ['a'] });
});

test('known services become targets, everything else passes through', () => {
    const result = resolveTargets(['--build-arg', 'X=1', 'a', '--no-cache', 'unknown'], ['a', 'b'], ['a']);

    assert.deepEqual(result, {
        targets: ['a'],
        passthrough: ['--build-arg', 'X=1', '--no-cache', 'unknown'],
        explicit: true,
    });
});

test('with no service named, every buildable service is a target', () => {
    const result = resolveTargets(['--pull'], ['a', 'b'], ['b']);

    assert.deepEqual(result, { targets: ['b'], passthrough: ['--pull'], explicit: false });
});
