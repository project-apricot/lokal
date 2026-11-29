import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LokalError } from '../src/errors.ts';
import { splitCommand } from '../src/hooks/command.ts';

test('splits on whitespace', () => {
    assert.deepEqual(splitCommand('node  scripts/pack.mjs\t--fast'), ['node', 'scripts/pack.mjs', '--fast']);
});

test('quotes group words, and an empty quoted string is a word', () => {
    assert.deepEqual(splitCommand(`sh -c "echo a b" 'c d' ""`), ['sh', '-c', 'echo a b', 'c d', '']);
});

test('a backslash escapes the next character', () => {
    assert.deepEqual(splitCommand('echo a\\ b "say \\"hi\\""'), ['echo', 'a b', 'say "hi"']);
});

test('shell syntax is not interpreted', () => {
    assert.deepEqual(splitCommand('echo $HOME && ls | cat'), ['echo', '$HOME', '&&', 'ls', '|', 'cat']);
});

test('an unterminated quote is an error', () => {
    assert.throws(() => splitCommand('echo "oops'), LokalError);
});
