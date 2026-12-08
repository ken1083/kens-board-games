import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const forbiddenPackage = ['react-router', 'dom'].join('-');
const forbiddenImport = new RegExp(
    `(?:from\\s+|import\\s*\\(\\s*|import\\s*)['"]${forbiddenPackage}['"]`
);

test('working-tree sources use the single react-router package', () => {
    const files = execFileSync(
        'git',
        ['-c', `safe.directory=${root.replace(/\\/g, '/')}`, 'ls-files', '--cached', '--others', '--exclude-standard', '--deduplicate', '-z'],
        { cwd: root, encoding: 'utf8' }
    )
        .split('\0')
        .filter(file => /\.(?:[cm]?[jt]sx?)$/.test(file) && existsSync(path.join(root, file)));

    const offenders = files.filter(file =>
        forbiddenImport.test(readFileSync(path.join(root, file), 'utf8'))
    );

    expect(offenders).toEqual([]);
});
