// Upgrades for databases created by an older version of the schema.
//
// schema.sql always describes the latest tables, so a brand-new database is
// already up to date, and a brand-new table (CREATE TABLE IF NOT EXISTS) is
// added to existing databases automatically too. When you change an existing
// table, also append a step here that makes the same change, for example:
//
//   (db) => db.exec('ALTER TABLE vms ADD COLUMN gpu TEXT'),
//
// Steps run once each, in order. Never edit or remove a step that has
// already been released; add a new one instead.

import type { DatabaseSync } from 'node:sqlite';

export const migrations: ((db: DatabaseSync) => void)[] = [
  // 1. Hide temporary passwords and reset links already saved in the email log
  //    (new emails are hidden when they are logged; see services/email.ts).
  (db) => {
    const rows = db.prepare('SELECT id, body FROM email_log').all() as { id: number; body: string }[];
    const update = db.prepare('UPDATE email_log SET body = ? WHERE id = ?');
    for (const { id, body } of rows) {
      const hidden = body
        .replace(/(Temporary password: )(?!\[hidden)\S+/g, '$1[hidden in the email log]')
        .replace(/\S*\/reset-password\?token=\S+/g, '[hidden in the email log]');
      if (hidden !== body) update.run(hidden, id);
    }
  },
];
