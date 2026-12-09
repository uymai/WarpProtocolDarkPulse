import { describe, it, expect } from 'vitest';
import { generateKeyPairSync, createPrivateKey, createSign, createVerify } from 'node:crypto';
import { normalizePrivateKey } from '@/lib/server/firebaseAdmin';

// A throwaway key generated per test run, in the PKCS#8 PEM form Google issues.
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const body = pem.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, '').trim();

function usable(key: string) {
  createPrivateKey(key); // throws if unparseable
  const sig = createSign('sha256').update('x').sign(key);
  return createVerify('sha256').update('x').verify(publicKey, sig);
}

describe('normalizePrivateKey', () => {
  it.each([
    ['unmodified PEM', pem],
    ['PEM with literal \\n escapes (as in the JSON file)', pem.replace(/\n/g, '\\n')],
    ['BEGIN/END lines removed', body],
    ['BEGIN/END removed, escaped newlines', body.replace(/\n/g, '\\n')],
    ['BEGIN/END removed, all on one line', body.replace(/\n/g, '')],
    ['header removed but footer kept', pem.replace('-----BEGIN PRIVATE KEY-----\n', '')],
    ['leading \\n left behind after removing the header', '\\n' + body.replace(/\n/g, '\\n') + '\\n'],
  ])('produces a usable key from: %s', (_name, input) => {
    expect(usable(normalizePrivateKey(input))).toBe(true);
  });
});
