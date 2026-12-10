import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORKER_DIR = path.resolve(__dirname, '..');
const MIGRATIONS_DIR = path.join(WORKER_DIR, 'migrations');

// Migrations 0002 and 0004 rebuild tables with PRAGMA foreign_keys=OFF and must NEVER be re-run blindly.
export const LEGACY_TABLE_REBUILD_MIGRATIONS = new Set([
  '0002_commerce_trust.sql',
  '0004_auth_oauth_2fa.sql',
]);

export function listMigrationFiles(dir = MIGRATIONS_DIR) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
}

export function planPendingMigrations(migrationFiles, appliedNamesSet) {
  return migrationFiles.filter((file) => !appliedNamesSet.has(file));
}

export function shouldAllowSeedExecution(args = []) {
  const wantsSeed = args.includes('--seed');
  if (!wantsSeed) return { allowed: false, reason: 'No --seed flag passed.' };
  const isRemote = args.includes('--remote');
  const confirmedB2 = args.includes('--confirm-seed-b2-objects');
  if (isRemote && !confirmedB2) {
    return {
      allowed: false,
      reason:
        'Refusing to run seed.sql against --remote D1 without --confirm-seed-b2-objects (ensure seed/* files exist in B2 first).',
    };
  }
  return { allowed: true };
}

function runWranglerD1(dbName, extraArgs) {
  const out = execFileSync('npx', ['wrangler', 'd1', 'execute', dbName, ...extraArgs], {
    cwd: WORKER_DIR,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return out;
}

function queryJson(dbName, remoteFlag, sql) {
  const args = [remoteFlag, '--json', '--command', sql].filter(Boolean);
  const raw = runWranglerD1(dbName, args);
  const parsed = JSON.parse(raw);
  const firstResult = Array.isArray(parsed) ? parsed[0] : parsed;
  return firstResult?.results || [];
}

function executeFile(dbName, remoteFlag, filePath) {
  const args = [remoteFlag, '--file', filePath].filter(Boolean);
  runWranglerD1(dbName, args);
}

function executeCommand(dbName, remoteFlag, sql) {
  const args = [remoteFlag, '--command', sql].filter(Boolean);
  runWranglerD1(dbName, args);
}

async function main() {
  const args = process.argv.slice(2);
  const isRemote = args.includes('--remote');
  const remoteFlag = isRemote ? '--remote' : '--local';
  const dbName = 'nexusbyte-db';
  const baselineLegacy = args.includes('--baseline-legacy');

  // 1. Ensure schema_migrations registry table exists
  executeCommand(
    dbName,
    remoteFlag,
    'CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);',
  );

  // 2. If baseline requested (for existing production D1 already initialized with schema.sql + 0002..0007),
  // mark legacy migrations applied without re-running PRAGMA foreign_keys=OFF rebuilds.
  if (baselineLegacy) {
    for (const file of listMigrationFiles()) {
      if (file <= '0007_production_alignment.sql') {
        executeCommand(
          dbName,
          remoteFlag,
          `INSERT OR IGNORE INTO schema_migrations (name) VALUES ('${file.replace(/'/g, "''")}');`,
        );
      }
    }
    console.log('Recorded 0002..0007 legacy baseline in schema_migrations.');
  }

  // 3. Auto-detect already-applied legacy tables so 0002/0004 are never accidentally re-run
  const appliedRows = queryJson(dbName, remoteFlag, 'SELECT name FROM schema_migrations;');
  const appliedSet = new Set(appliedRows.map((r) => String(r.name)));

  const existingTables = new Set(
    queryJson(dbName, remoteFlag, "SELECT name FROM sqlite_master WHERE type='table';").map((r) =>
      String(r.name),
    ),
  );
  if (existingTables.has('license_keys') && !appliedSet.has('0002_commerce_trust.sql')) {
    console.log('Detected license_keys table; marking 0002_commerce_trust.sql as already applied (skipping foreign_keys=OFF rebuild).');
    executeCommand(
      dbName,
      remoteFlag,
      "INSERT OR IGNORE INTO schema_migrations (name) VALUES ('0002_commerce_trust.sql');",
    );
    appliedSet.add('0002_commerce_trust.sql');
  }
  if (existingTables.has('auth_nonces') && !appliedSet.has('0004_auth_oauth_2fa.sql')) {
    console.log('Detected auth_nonces table; marking 0004_auth_oauth_2fa.sql as already applied (skipping foreign_keys=OFF rebuild).');
    executeCommand(
      dbName,
      remoteFlag,
      "INSERT OR IGNORE INTO schema_migrations (name) VALUES ('0004_auth_oauth_2fa.sql');",
    );
    appliedSet.add('0004_auth_oauth_2fa.sql');
  }

  const allFiles = listMigrationFiles();
  const pending = planPendingMigrations(allFiles, appliedSet);

  for (const file of pending) {
    if (LEGACY_TABLE_REBUILD_MIGRATIONS.has(file) && existingTables.has('products')) {
      console.warn(`Skipping ${file}: destructive table rebuild migration must not run on an existing database.`);
      continue;
    }
    console.log(`Applying migration ${file} (${isRemote ? 'remote' : 'local'})...`);
    executeFile(dbName, remoteFlag, path.join('migrations', file));
    executeCommand(
      dbName,
      remoteFlag,
      `INSERT OR IGNORE INTO schema_migrations (name) VALUES ('${file.replace(/'/g, "''")}');`,
    );
  }

  if (args.includes('--seed')) {
    const seedDecision = shouldAllowSeedExecution(args);
    if (!seedDecision.allowed) {
      console.error(seedDecision.reason);
      process.exitCode = 1;
      return;
    }
    console.log('Applying seed.sql...');
    executeFile(dbName, remoteFlag, 'seed.sql');
  }

  console.log('Migration run complete.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
