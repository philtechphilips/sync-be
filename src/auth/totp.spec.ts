import {
  base32Decode,
  base32Encode,
  generateRecoveryCodes,
  generateTotpSecret,
  normalizeRecoveryCode,
  otpauthUrl,
  totpAt,
  verifyTotp,
} from './totp';

// RFC 6238 appendix B: the ASCII seed "12345678901234567890", 8 digits.
const SEED = base32Encode(Buffer.from('12345678901234567890'));
const vectors: [number, string][] = [
  [59, '94287082'],
  [1111111109, '07081804'],
  [1111111111, '14050471'],
  [1234567890, '89005924'],
  [2000000000, '69279037'],
  [20000000000, '65353130'],
];

describe('totp', () => {
  it('matches the RFC 6238 SHA-1 test vectors', () => {
    for (const [time, code] of vectors) {
      expect(totpAt(SEED, Math.floor(time / 30), 'sha1', 8)).toBe(code);
    }
  });

  it('round-trips base32', () => {
    const secret = generateTotpSecret();
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(base32Encode(base32Decode(secret))).toBe(secret);
    expect(base32Decode('mfrg gzdf mztw q2lk').toString()).toBe('abcdefghij');
  });

  it('accepts the current code and one step of drift, and refuses reuse', () => {
    const secret = generateTotpSecret();
    const now = 1_800_000_000_000;
    const step = Math.floor(now / 30000);
    expect(verifyTotp(secret, totpAt(secret, step), null, now)).toBe(step);
    expect(verifyTotp(secret, totpAt(secret, step - 1), null, now)).toBe(
      step - 1,
    );
    expect(verifyTotp(secret, totpAt(secret, step + 1), null, now)).toBe(
      step + 1,
    );
    expect(verifyTotp(secret, totpAt(secret, step - 2), null, now)).toBeNull();
    // Already used: the same step and anything earlier are refused.
    expect(verifyTotp(secret, totpAt(secret, step), step, now)).toBeNull();
    expect(verifyTotp(secret, '12345', null, now)).toBeNull();
    expect(verifyTotp(secret, 'abcdef', null, now)).toBeNull();
  });

  it('builds an otpauth URL and readable recovery codes', () => {
    const url = otpauthUrl('JBSWY3DPEHPK3PXP', 'ada@example.com');
    expect(url).toBe(
      'otpauth://totp/SynqDB%3Aada%40example.com?secret=JBSWY3DPEHPK3PXP&issuer=SynqDB&algorithm=SHA1&digits=6&period=30',
    );
    const codes = generateRecoveryCodes();
    expect(codes).toHaveLength(8);
    expect(new Set(codes).size).toBe(8);
    for (const c of codes) expect(c).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}$/);
    expect(normalizeRecoveryCode(' ABCD-efgh ')).toBe('abcdefgh');
  });
});
