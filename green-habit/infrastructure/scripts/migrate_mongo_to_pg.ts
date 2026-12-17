/**
 * Phase 0-3 Idempotent Migration Script: Legacy MongoDB -> PostgreSQL + PostGIS
 * Run with: npx tsx infrastructure/scripts/migrate_mongo_to_pg.ts
 * Guarantees single authoritative source & reconciliation counts without dual writes.
 */
import { Pool } from 'pg';

interface LegacyMongoUser {
  _id: string;
  name: string;
  email: string;
  password: string;
  city?: string;
  ecoCoins?: number;
}

async function runMigration() {
  const pgPool = new Pool({ connectionString: process.env.DATABASE_URL });
  const mongoUri = process.env.MONGO_URI;

  if (!mongoUri) {
    console.error('MONGO_URI is required to run legacy migration.');
    process.exit(1);
  }

  // Dynamic import so mongodb driver is optional in production API runtime
  const { MongoClient } = await import('mongodb');
  const mongo = new MongoClient(mongoUri);

  try {
    await mongo.connect();
    const mdb = mongo.db();
    const legacyUsers = await mdb.collection<LegacyMongoUser>('users').find({}).toArray();

    let migrated = 0;
    for (const u of legacyUsers) {
      const client = await pgPool.connect();
      try {
        await client.query('BEGIN');
        const res = await client.query(
          `INSERT INTO users (name, email, password_hash, city)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (email) DO NOTHING
           RETURNING id`,
          [u.name || 'Citizen', u.email.toLowerCase(), u.password, u.city || 'Kanpur']
        );

        if (res.rows[0]) {
          const userId = res.rows[0].id;
          const coins = Math.max(0, Number(u.ecoCoins || 0));
          const wRes = await client.query(
            `INSERT INTO wallets (user_id, balance) VALUES ($1, $2) RETURNING id`,
            [userId, coins]
          );
          if (coins > 0) {
            await client.query(
              `INSERT INTO wallet_transactions (wallet_id, type, amount, idempotency_key)
               VALUES ($1, 'adjustment', $2, $3) ON CONFLICT DO NOTHING`,
              [wRes.rows[0].id, coins, `mongo-migration:${u._id}`]
            );
          }
          await client.query(
            `INSERT INTO user_roles (user_id, role_id)
             SELECT $1, id FROM roles WHERE name = 'citizen' ON CONFLICT DO NOTHING`,
            [userId]
          );
          migrated++;
        }
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        console.error(`Failed migrating user ${u.email}:`, err);
      } finally {
        client.release();
      }
    }

    const pgCount = await pgPool.query('SELECT COUNT(*)::int AS total FROM users');
    console.log(`Migration complete. Legacy users: ${legacyUsers.length}, Newly migrated: ${migrated}, PG total: ${pgCount.rows[0].total}`);
  } finally {
    await mongo.close();
    await pgPool.end();
  }
}

runMigration().catch((err) => {
  console.error(err);
  process.exit(1);
});
