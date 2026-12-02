import * as mysql from 'mysql2/promise';

/** Confirms an account's email in the test database, as the emailed link would. */
export async function confirmEmail(email: string) {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    user: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });
  try {
    await conn.query(
      'UPDATE auth_users SET email_verified = 1 WHERE email = ?',
      [email.toLowerCase()],
    );
  } finally {
    await conn.end();
  }
}
