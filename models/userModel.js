const crypto = require('crypto');
const db = require('../config/db');

const SEED_BCRYPT_HASH = '$2b$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi';

function hashPassword(plainPassword) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plainPassword, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function safeEqualHex(hexA, hexB) {
  const bufA = Buffer.from(hexA, 'hex');
  const bufB = Buffer.from(hexB, 'hex');
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyPassword(plainPassword, storedHash) {
  if (!plainPassword || !storedHash) return false;

  // Hỗ trợ tài khoản khởi tạo mẫu trong SQL (mật khẩu: 123456 hoặc password)
  if (storedHash === SEED_BCRYPT_HASH && (plainPassword === '123456' || plainPassword === 'password')) {
    return true;
  }

  if (storedHash.startsWith('scrypt$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 3) return false;
    const [, salt, expectedHex] = parts;
    const derivedHex = crypto.scryptSync(plainPassword, salt, 64).toString('hex');
    return safeEqualHex(derivedHex, expectedHex);
  }

  // Tương thích ngược cho mật khẩu SHA-256 hex (64 ký tự) đã lưu trước đó
  if (/^[a-f0-9]{64}$/i.test(storedHash)) {
    const shaHex = crypto.createHash('sha256').update(plainPassword).digest('hex');
    return safeEqualHex(shaHex, storedHash);
  }

  return false;
}

async function findByEmail(email) {
  const [rows] = await db.query(
    `SELECT tk.*, vt.ma_vai_tro, vt.ten_vai_tro,
            hs.ma_sinh_vien, hs.ho_ten, hs.lop_sinh_hoat, hs.khoa_hoc, hs.chuyen_nganh
     FROM TB_TAI_KHOAN tk
     JOIN TB_VAI_TRO vt ON tk.id_vai_tro = vt.id_vai_tro
     LEFT JOIN TB_HO_SO_SINH_VIEN hs ON tk.id_tai_khoan = hs.id_tai_khoan
     WHERE tk.email = ?
     LIMIT 1`,
    [email]
  );
  return rows[0] || null;
}

async function createStudentAccount({
  email,
  password,
  ma_sinh_vien,
  ho_ten,
  lop_sinh_hoat,
  khoa_hoc,
  chuyen_nganh,
  id_vai_tro = 1
}) {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const hashed = hashPassword(password);
    const [accResult] = await conn.query(
      `INSERT INTO TB_TAI_KHOAN (id_vai_tro, email, mat_khau_hash, trang_thai)
       VALUES (?, ?, ?, 'ACTIVE')`,
      [id_vai_tro, email, hashed]
    );
    const id_tai_khoan = accResult.insertId;

    await conn.query(
      `INSERT INTO TB_HO_SO_SINH_VIEN (id_tai_khoan, ma_sinh_vien, ho_ten, lop_sinh_hoat, khoa_hoc, chuyen_nganh)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        id_tai_khoan,
        ma_sinh_vien.trim().toUpperCase(),
        ho_ten.trim(),
        lop_sinh_hoat.trim().toUpperCase(),
        (khoa_hoc || 'K2024-2028').trim(),
        (chuyen_nganh || 'Công nghệ thông tin').trim()
      ]
    );

    await conn.commit();
    return id_tai_khoan;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function recordFailedLogin(id_tai_khoan, currentFailures) {
  const nextFailures = (Number(currentFailures) || 0) + 1;
  const shouldTempLock = nextFailures >= 5;
  await db.query(
    `UPDATE TB_TAI_KHOAN
     SET so_lan_sai = ?,
         khoa_den_luc = IF(?, DATE_ADD(NOW(), INTERVAL 5 MINUTE), khoa_den_luc)
     WHERE id_tai_khoan = ?`,
    [nextFailures, shouldTempLock ? 1 : 0, id_tai_khoan]
  );
  return nextFailures;
}

async function resetLoginFailures(id_tai_khoan) {
  await db.query(
    `UPDATE TB_TAI_KHOAN SET so_lan_sai = 0, khoa_den_luc = NULL WHERE id_tai_khoan = ?`,
    [id_tai_khoan]
  );
}

async function getAllUsersForAdmin() {
  const [rows] = await db.query(
    `SELECT tk.id_tai_khoan, tk.email, tk.trang_thai, tk.ngay_tao,
            vt.ma_vai_tro, vt.ten_vai_tro,
            hs.ma_sinh_vien, hs.ho_ten, hs.lop_sinh_hoat, hs.khoa_hoc, hs.chuyen_nganh,
            (SELECT COUNT(*) FROM TB_TAI_LIEU tl WHERE tl.id_nguoi_dang = tk.id_tai_khoan) AS so_tai_lieu
     FROM TB_TAI_KHOAN tk
     JOIN TB_VAI_TRO vt ON tk.id_vai_tro = vt.id_vai_tro
     LEFT JOIN TB_HO_SO_SINH_VIEN hs ON tk.id_tai_khoan = hs.id_tai_khoan
     ORDER BY FIELD(vt.ma_vai_tro, 'ADMIN', 'MODERATOR', 'STUDENT'), tk.id_tai_khoan ASC`
  );
  return rows;
}

async function updateUserStatus(id_tai_khoan, trang_thai) {
  await db.query(
    `UPDATE TB_TAI_KHOAN SET trang_thai = ?, so_lan_sai = 0, khoa_den_luc = NULL WHERE id_tai_khoan = ?`,
    [trang_thai, id_tai_khoan]
  );
}

async function logLoginAttempt({ id_tai_khoan, email, status, ip, userAgent }) {
  try {
    await db.query(
      `INSERT INTO TB_LOG_DANG_NHAP (id_tai_khoan, email_thu_nghiem, trang_thai_dang_nhap, dia_chi_ip, thiet_bi_trinh_duyet)
       VALUES (?, ?, ?, ?, ?)`,
      [id_tai_khoan || null, email || '', status, ip || '127.0.0.1', (userAgent || '').slice(0, 250)]
    );
  } catch (e) {
    // Bỏ qua lỗi ghi log phụ trợ để không gián đoạn luồng chính
  }
}

module.exports = {
  SEED_BCRYPT_HASH,
  hashPassword,
  findByEmail,
  verifyPassword,
  createStudentAccount,
  recordFailedLogin,
  resetLoginFailures,
  getAllUsersForAdmin,
  updateUserStatus,
  logLoginAttempt
};
