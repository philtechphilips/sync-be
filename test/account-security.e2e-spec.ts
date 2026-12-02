/**
 * Email verification, two-factor login and hashed agent keys.
 * Needs only the MySQL container: SYNQ_E2E=1 npm run test:e2e -- account-security
 */
import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { createHash } from 'crypto';
import * as mysql from 'mysql2/promise';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { config } from '../src/config/config.service';
import { currentStep, totpAt } from '../src/auth/totp';

const run = process.env.SYNQ_E2E === '1' ? describe : describe.skip;
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

async function meta(sql: string, params: unknown[] = []) {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    user: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });
  try {
    const [rows] = await conn.query(sql, params);
    return rows as any[];
  } finally {
    await conn.end();
  }
}

run('account security (e2e)', () => {
  let app: NestExpressApplication;
  const jwt = new JwtService();
  const server = () => app.getHttpServer();
  const login = (email: string, password = 'correct horse') =>
    request(server()).post('/v1/auth/login').send({ email, password });

  beforeAll(async () => {
    const conn = await mysql.createConnection({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT),
      user: process.env.DB_USERNAME,
      password: process.env.DB_PASSWORD,
      multipleStatements: true,
    });
    await conn.query(
      'DROP DATABASE IF EXISTS synq_meta_test; CREATE DATABASE synq_meta_test;',
    );
    await conn.end();
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({
      bodyParser: false,
    });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  // ─── Email verification ─────────────────────────────────────────────

  it('requires new password accounts to confirm their email', async () => {
    const reg = await request(server())
      .post('/v1/auth/register')
      .send({ email: 'New@Example.com', password: 'correct horse' });
    expect(reg.status).toBe(201);
    expect(reg.body.verification_required).toBe(true);

    const blocked = await login('new@example.com');
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('EMAIL_NOT_VERIFIED');
    // A wrong password still gets the generic answer, not the hint.
    expect((await login('new@example.com', 'wrong pass')).status).toBe(401);

    const resend = await request(server())
      .post('/v1/auth/resend-verification')
      .send({ email: 'new@example.com' });
    const resendUnknown = await request(server())
      .post('/v1/auth/resend-verification')
      .send({ email: 'nobody@example.com' });
    expect(resend.body).toEqual(resendUnknown.body); // no account probing

    const [user] = await meta(
      'SELECT id, email FROM auth_users WHERE email = ?',
      ['new@example.com'],
    );
    const sign = (payload: object, secret = config.JWT.VERIFY_SECRET) =>
      jwt.sign(payload, { secret, expiresIn: '1h' });
    const verify = (token: string) =>
      request(server()).post('/v1/auth/verify-email').send({ token });

    // Signed with another secret, for another purpose, or another address.
    expect(
      (
        await verify(
          sign(
            { sub: user.id, type: 'verify_email', email: user.email },
            'wrong',
          ),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await verify(
          sign({ sub: user.id, type: 'password_reset', email: user.email }),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await verify(
          sign({ sub: user.id, type: 'verify_email', email: 'x@example.com' }),
        )
      ).status,
    ).toBe(400);

    const ok = await verify(
      sign({ sub: user.id, type: 'verify_email', email: user.email }),
    );
    expect(ok.status).toBe(200);
    const signedIn = await login('new@example.com');
    expect(signedIn.status).toBe(200);
    expect(signedIn.body.user.email_verified).toBe(true);
  });

  it('lets accounts from before verification keep signing in', async () => {
    await request(server())
      .post('/v1/auth/register')
      .send({ email: 'old@example.com', password: 'correct horse' });
    // As the migration leaves existing rows: verification not required.
    await meta(
      'UPDATE auth_users SET email_verification_required = 0 WHERE email = ?',
      ['old@example.com'],
    );
    expect((await login('old@example.com')).status).toBe(200);
  });

  // ─── Two-factor login ───────────────────────────────────────────────

  it('turns on two-factor login and then requires a code', async () => {
    const first = await login('new@example.com');
    const auth = { Authorization: `Bearer ${first.body.access_token}` };

    const setup = await request(server()).post('/v1/auth/2fa/setup').set(auth);
    expect(setup.status).toBe(201);
    const { secret, otpauthUrl } = setup.body;
    expect(otpauthUrl).toContain(`secret=${secret}`);
    const [stored] = await meta(
      'SELECT totp_secret, totp_enabled FROM auth_users WHERE email = ?',
      ['new@example.com'],
    );
    expect(stored.totp_secret).not.toContain(secret); // encrypted at rest
    expect(Number(stored.totp_enabled)).toBe(0); // not on until confirmed

    expect(
      (
        await request(server())
          .post('/v1/auth/2fa/enable')
          .set(auth)
          .send({ code: '000000' })
      ).status,
    ).toBe(400);
    const code = totpAt(secret, currentStep());
    const enabled = await request(server())
      .post('/v1/auth/2fa/enable')
      .set(auth)
      .send({ code });
    expect(enabled.status).toBe(201);
    const recovery: string[] = enabled.body.recoveryCodes;
    expect(recovery).toHaveLength(8);

    // The password alone no longer signs in.
    const pw = await login('new@example.com');
    expect(pw.status).toBe(200);
    expect(pw.body.mfa_required).toBe(true);
    expect(pw.body.access_token).toBeUndefined();
    expect(String(pw.headers['set-cookie'] ?? '')).not.toMatch(/synq_rt=/);

    const step2 = (mfa_token: string, c: string) =>
      request(server())
        .post('/v1/auth/2fa/verify')
        .send({ mfa_token, code: c });
    expect((await step2(pw.body.mfa_token, '123456')).status).toBe(401);
    expect((await step2('not-a-token', code)).status).toBe(401);
    // The code that enabled 2FA was used already, so it's refused again.
    expect((await step2(pw.body.mfa_token, code)).status).toBe(401);

    // A recovery code works once.
    const done = await step2(pw.body.mfa_token, recovery[0].toUpperCase());
    expect(done.status).toBe(200);
    expect(done.body.access_token).toBeTruthy();
    expect(String(done.headers['set-cookie'])).toMatch(/synq_rt=.+HttpOnly/i);
    const again = await login('new@example.com');
    expect((await step2(again.body.mfa_token, recovery[0])).status).toBe(401);

    const profile = await request(server())
      .get('/v1/auth/status')
      .set({ Authorization: `Bearer ${done.body.access_token}` });
    expect(profile.body.two_factor_enabled).toBe(true);

    // Turning it off needs a code too.
    const off = (c: string) =>
      request(server())
        .post('/v1/auth/2fa/disable')
        .set({ Authorization: `Bearer ${done.body.access_token}` })
        .send({ code: c });
    expect((await off('999999')).status).toBe(400);
    expect((await off(recovery[1])).status).toBe(201);
    const plain = await login('new@example.com');
    expect(plain.body.mfa_required).toBeUndefined();
    expect(plain.body.access_token).toBeTruthy();
  });

  // ─── Agent keys ─────────────────────────────────────────────────────

  it('stores agent keys only as hashes and shows each one once', async () => {
    const auth = {
      Authorization: `Bearer ${(await login('old@example.com')).body.access_token}`,
    };
    const before = await request(server()).get('/v1/auth/agent-key').set(auth);
    expect(before.body).toEqual({ hasKey: false });

    const issued = await request(server())
      .post('/v1/auth/rotate-agent-key')
      .set(auth);
    const key: string = issued.body.agentKey;
    expect(key).toMatch(/^synq_ak_[A-Za-z0-9_-]{43}$/);
    const after = await request(server()).get('/v1/auth/agent-key').set(auth);
    expect(after.body).toEqual({ hasKey: true }); // never the key itself
    const [row] = await meta(
      'SELECT agentKeyHash FROM auth_users WHERE email = ?',
      ['old@example.com'],
    );
    expect(row.agentKeyHash).toBe(sha256(key));
    const columns = await meta("SHOW COLUMNS FROM auth_users LIKE 'agentKey'");
    expect(columns).toHaveLength(0);
  });

  it('hands a CLI login its new key once, then forgets it', async () => {
    const auth = {
      Authorization: `Bearer ${(await login('old@example.com')).body.access_token}`,
    };
    const init = await request(server())
      .post('/v1/auth/cli-login/init')
      .send({ hostname: 'laptop' });
    const { loginToken, userCode } = init.body;
    expect(
      (await request(server()).get(`/v1/auth/cli-login/poll/${loginToken}`))
        .body.status,
    ).toBe('pending');
    await request(server())
      .post('/v1/auth/cli-login/authorize')
      .set(auth)
      .send({ loginToken, userCode });
    const [pending] = await meta(
      'SELECT agentKeyCipher FROM cli_login_requests',
    );
    expect(pending.agentKeyCipher).toMatch(/^[0-9a-f]+:[0-9a-f]+:[0-9a-f]+$/);

    const poll = await request(server()).get(
      `/v1/auth/cli-login/poll/${loginToken}`,
    );
    expect(poll.body.status).toBe('authorized');
    const [row] = await meta(
      'SELECT agentKeyHash FROM auth_users WHERE email = ?',
      ['old@example.com'],
    );
    expect(row.agentKeyHash).toBe(sha256(poll.body.agentKey));
    // Collected once: the request and its encrypted key are gone.
    expect(await meta('SELECT id FROM cli_login_requests')).toHaveLength(0);
    expect(
      (await request(server()).get(`/v1/auth/cli-login/poll/${loginToken}`))
        .status,
    ).toBe(400);
  });
});
