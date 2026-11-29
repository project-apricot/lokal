import { LokalError } from '../errors.ts';

type Quote = '"' | "'" | undefined;

/**
 * Splits a command string into words the way Docker Compose does for a string `command`:
 * whitespace separates words, quotes group them, a backslash escapes the next character.
 * No shell is involved, so pipes, `&&` and `$VAR` are not interpreted.
 */
export function splitCommand(text: string): string[] {
    const words: string[] = [];
    let current = '';
    let inWord = false;
    let quote: Quote;
    for (let index = 0; index < text.length; index++) {
        const char = text[index]!;
        if (quote === "'") {
            if (char === "'") {
                quote = undefined;
            } else {
                current += char;
            }
        } else if (char === '\\' && index + 1 < text.length) {
            index += 1;
            current += text[index]!;
            inWord = true;
        } else if (quote === '"') {
            if (char === '"') {
                quote = undefined;
            } else {
                current += char;
            }
        } else if (char === '"' || char === "'") {
            quote = char;
            inWord = true;
        } else if (/\s/.test(char)) {
            if (inWord) {
                words.push(current);
                current = '';
                inWord = false;
            }
        } else {
            current += char;
            inWord = true;
        }
    }
    if (quote) {
        throw new LokalError(`unterminated ${quote} quote in command: ${text}`);
    }
    if (inWord) {
        words.push(current);
    }
    return words;
}
