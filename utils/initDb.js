const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

const db = require('../config/db');
const { hashPassword, SEED_BCRYPT_HASH } = require('../models/userModel');
const { seedAllData } = require('../seed-data');

const SQL_PATH = path.resolve(__dirname, '..', 'database', 'ued_docshare_mysql.sql');

function stripDatabaseStatements(rawSql) {
  return rawSql
    .replace(/^\s*DROP\s+DATABASE\s+IF\s+EXISTS\s+[^;]+;\s*$/gim, '')
    .replace(/^\s*CREATE\s+DATABASE[\s\S]*?;\s*$/gim, '')
    .replace(/^\s*USE\s+[^;]+;\s*$/gim, '')
    .replace(/^\s*SHOW\s+TABLES\s*;\s*$/gim, '');
}

async function applyEnvStaffPassword(email, newPassword) {
  if (!newPassword || !newPassword.trim()) return;
  const [rows] = await db.query(
    `SELECT id_tai_khoan, mat_khau_hash FROM TB_TAI_KHOAN WHERE LOWER(email) = LOWER(?) LIMIT 1`,
    [email]
  );
  if (rows.length === 0) return;

  if (rows[0].mat_khau_hash === SEED_BCRYPT_HASH || process.env.FORCE_RESET_STAFF_PASSWORDS === 'true') {
    await db.query(
      `UPDATE TB_TAI_KHOAN SET mat_khau_hash = ?, so_lan_sai = 0, khoa_den_luc = NULL WHERE id_tai_khoan = ?`,
      [hashPassword(newPassword.trim()), rows[0].id_tai_khoan]
    );
    console.log(`[DB INIT] Da cap nhat mat khau bao mat tu bien moi truong cho ${email}`);
  }
}

async function syncStudentDisplayNames() {
  const migrations = [
    { email: 'sv1.24cntt1@ued.udn.vn', from: ['Trần Quốc Trường', 'Trương Quốc Anh '], to: 'Trương Quốc Anh' },
    { email: 'sv13.24cntt1@ued.udn.vn', from: ['Bùi Xuân Khánh'], to: 'Phan Nhật Hào' },
    { email: 'sv9.22cntt1@ued.udn.vn', from: ['Phan Nhật Hào', 'Lê Nhật Hào'], to: 'Bùi Xuân Khánh' }
  ];

  for (const m of migrations) {
    const placeholders = m.from.map(() => '?').join(', ');
    await db.query(
      `UPDATE TB_HO_SO_SINH_VIEN hs
       JOIN TB_TAI_KHOAN tk ON hs.id_tai_khoan = tk.id_tai_khoan
       SET hs.ho_ten = ?
       WHERE LOWER(tk.email) = LOWER(?)
         AND CAST(hs.ho_ten AS BINARY) IN (${placeholders})`,
      [m.to, m.email, ...m.from]
    );
  }
}

async function initDbIfNeeded() {
  const [tables] = await db.query(`SHOW TABLES LIKE 'TB_TAI_KHOAN'`);
  if (tables.length === 0) {
    console.log('[DB INIT] Phat hien CSDL trong -> dang tu dong tao 20 bang tu database/ued_docshare_mysql.sql...');
    const rawSql = await fs.promises.readFile(SQL_PATH, 'utf8');
    const cleanSql = stripDatabaseStatements(rawSql);

    const cfg = db.resolveDbConfig();
    const conn = await mysql.createConnection({
      ...cfg,
      multipleStatements: true,
      charset: 'utf8mb4'
    });
    try {
      await conn.query(cleanSql);
    } finally {
      await conn.end();
    }
    console.log('[DB INIT] Khoi tao xong luoc do 20 bang & du lieu goc.');

    if (process.env.AUTO_SEED !== 'false') {
      await seedAllData({ exitWhenDone: false });
    }
  }

  await syncStudentDisplayNames();
  await applyEnvStaffPassword('admin.cntt@ued.udn.vn', process.env.ADMIN_PASSWORD);
  await applyEnvStaffPassword('mod.cntt@ued.udn.vn', process.env.MOD_PASSWORD);
}

module.exports = {
  initDbIfNeeded
};
