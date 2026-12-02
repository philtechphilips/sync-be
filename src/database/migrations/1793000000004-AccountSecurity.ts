import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

/**
 * - Agent keys are stored as SHA-256 hashes (existing keys are converted,
 *   so running agents keep working).
 * - New password accounts must verify their email; existing ones are not
 *   affected (email_verification_required defaults to false).
 * - Columns for two-factor login, and for handing a new agent key to the CLI.
 * Every step checks the schema first, so it can run again safely.
 */
export class AccountSecurity1793000000004 implements MigrationInterface {
  name = 'AccountSecurity1793000000004';

  public async up(q: QueryRunner): Promise<void> {
    if (!(await q.hasColumn('auth_users', 'agentKeyHash'))) {
      await q.addColumn(
        'auth_users',
        new TableColumn({
          name: 'agentKeyHash',
          type: 'char',
          length: '64',
          isNullable: true,
          isUnique: true,
        }),
      );
    }
    if (await q.hasColumn('auth_users', 'agentKey')) {
      await q.query(
        'UPDATE `auth_users` SET `agentKeyHash` = SHA2(`agentKey`, 256) WHERE `agentKey` IS NOT NULL AND `agentKeyHash` IS NULL',
      );
      await q.dropColumn('auth_users', 'agentKey');
    }

    const columns: TableColumn[] = [
      new TableColumn({
        name: 'email_verification_required',
        type: 'tinyint',
        default: 0,
      }),
      new TableColumn({ name: 'totp_secret', type: 'text', isNullable: true }),
      new TableColumn({ name: 'totp_enabled', type: 'tinyint', default: 0 }),
      new TableColumn({
        name: 'totp_recovery_codes',
        type: 'text',
        isNullable: true,
      }),
      new TableColumn({
        name: 'totp_last_step',
        type: 'bigint',
        isNullable: true,
      }),
    ];
    for (const column of columns) {
      if (!(await q.hasColumn('auth_users', column.name)))
        await q.addColumn('auth_users', column);
    }

    if (
      (await q.hasTable('cli_login_requests')) &&
      !(await q.hasColumn('cli_login_requests', 'agentKeyCipher'))
    ) {
      await q.addColumn(
        'cli_login_requests',
        new TableColumn({
          name: 'agentKeyCipher',
          type: 'text',
          isNullable: true,
        }),
      );
    }
  }

  public async down(q: QueryRunner): Promise<void> {
    // Hashed keys can't be turned back into keys: agents must log in again.
    for (const column of [
      'totp_last_step',
      'totp_recovery_codes',
      'totp_enabled',
      'totp_secret',
      'email_verification_required',
    ]) {
      if (await q.hasColumn('auth_users', column))
        await q.dropColumn('auth_users', column);
    }
    if (await q.hasColumn('cli_login_requests', 'agentKeyCipher'))
      await q.dropColumn('cli_login_requests', 'agentKeyCipher');
  }
}
