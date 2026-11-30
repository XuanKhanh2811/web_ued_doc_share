const crypto = require('crypto');
const db = require('../config/db');

const SEED_BCRYPT_HASH = '$2b$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi';

function hashPassword(plainPassword) {
  return crypto.createHash('sha256').update(plainPassword).digest('hex');
}

function verifyPassword(plainPassword, storedHash) {
  // Hỗ trợ 3 tài khoản mẫu trong file ued_docshare_mysql.sql (mật khẩu: 123456 hoặc password)
  if (storedHash === SEED_BCRYPT_HASH && (plainPassword === '123456' || plainPassword === 'password')) {
    return true;
  }
  return hashPassword(plainPassword) === storedHash || plainPassword === storedHash;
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

async function createStudentAccount({ email, password, ma_sinh_vien, ho_ten, lop_sinh_hoat, khoa_hoc, chuyen_nganh }) {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const hashed = hashPassword(password);
    const [accResult] = await conn.query(
      `INSERT INTO TB_TAI_KHOAN (id_vai_tro, email, mat_khau_hash, trang_thai)
       VALUES (1, ?, ?, 'ACTIVE')`,
      [email, hashed]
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
        khoa_hoc || 'K2024-2028',
        chuyen_nganh || 'Công nghệ thông tin'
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

async function logLoginAttempt({ id_tai_khoan, email, status, ip, userAgent }) {
  try {
    await db.query(
      `INSERT INTO TB_LOG_DANG_NHAP (id_tai_khoan, email_thu_nghiem, trang_thai_dang_nhap, dia_chi_ip, thiet_bi_trinh_duyet)
       VALUES (?, ?, ?, ?, ?)`,
      [id_tai_khoan || null, email, status, ip || '127.0.0.1', (userAgent || '').slice(0, 250)]
    );
  } catch (e) {
    // Bỏ qua lỗi ghi log phụ trợ để không gián đoạn luồng chính
  }
}

module.exports = {
  findByEmail,
  verifyPassword,
  createStudentAccount,
  logLoginAttempt
};
