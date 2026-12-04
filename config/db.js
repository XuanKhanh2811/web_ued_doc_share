const mysql = require('mysql2');
require('dotenv').config();

function resolveDbConfig() {
  const rawUrl = process.env.MYSQL_URL || process.env.MYSQL_PUBLIC_URL || process.env.DATABASE_URL;
  let cfg;
  if (rawUrl) {
    const parsed = new URL(rawUrl);
    cfg = {
      host: parsed.hostname,
      port: Number(parsed.port) || 3306,
      user: decodeURIComponent(parsed.username || 'root'),
      password: decodeURIComponent(parsed.password || ''),
      database: parsed.pathname.replace(/^\/+/, '') || 'railway'
    };
    const sslMode = (parsed.searchParams.get('ssl-mode') || parsed.searchParams.get('ssl') || '').toLowerCase();
    if (sslMode === 'required' || sslMode === 'true') {
      cfg.ssl = { rejectUnauthorized: false };
    }
  } else {
    cfg = {
      host: process.env.MYSQLHOST || process.env.DB_HOST || 'localhost',
      port: Number(process.env.MYSQLPORT || process.env.DB_PORT) || 3306,
      user: process.env.MYSQLUSER || process.env.DB_USER || 'root',
      password: process.env.MYSQLPASSWORD !== undefined ? process.env.MYSQLPASSWORD : (process.env.DB_PASSWORD || ''),
      database: process.env.MYSQLDATABASE || process.env.DB_NAME || 'ued_docshare'
    };
  }

  cfg.allowPublicKeyRetrieval = true;
  if (process.env.DB_SSL === 'true' && !cfg.ssl) {
    cfg.ssl = { rejectUnauthorized: false };
  }
  return cfg;
}

const pool = mysql.createPool({
  ...resolveDbConfig(),
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  charset: 'utf8mb4'
});

const promisePool = pool.promise();
promisePool.resolveDbConfig = resolveDbConfig;

module.exports = promisePool;
