const { Sequelize } = require('sequelize');
const { DB_STORAGE } = require('./env');

// Same SQLite sandbox database for both DEV and PROD sandbox deployments
const sequelize = new Sequelize({
  dialect: 'sqlite',
  storage: DB_STORAGE,
  logging: false,
  retry: {
    match: [/SQLITE_BUSY/i, /database is locked/i],
    max: 5
  },
  pool: {
    max: 5,
    min: 0,
    acquire: 30000,
    idle: 10000
  }
});

let _pragmasApplied = false;

/**
 * Configures SQLite for safe concurrent read/write operations on startup.
 * Uses WAL journal mode (on file-backed DBs), 5s busy timeout, and FK checks.
 */
async function configureSqlitePragmas() {
  if (_pragmasApplied) return;
  try {
    await sequelize.query('PRAGMA busy_timeout = 5000;');
    await sequelize.query('PRAGMA foreign_keys = ON;');
    if (DB_STORAGE && DB_STORAGE !== ':memory:') {
      await sequelize.query('PRAGMA journal_mode = WAL;');
      await sequelize.query('PRAGMA synchronous = NORMAL;');
    }
    _pragmasApplied = true;
  } catch (err) {
    console.warn('⚠️ Failed to apply SQLite PRAGMAs:', err.message);
  }
}

sequelize.configureSqlitePragmas = configureSqlitePragmas;

module.exports = sequelize;