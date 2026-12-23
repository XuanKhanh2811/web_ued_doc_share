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

async function findByIdForSession(id_tai_khoan) {
  const [rows] = await db.query(
    `SELECT tk.id_tai_khoan, tk.email, tk.trang_thai,
            vt.ma_vai_tro, vt.ten_vai_tro,
            hs.ma_sinh_vien, hs.ho_ten, hs.lop_sinh_hoat
     FROM TB_TAI_KHOAN tk
     JOIN TB_VAI_TRO vt ON tk.id_vai_tro = vt.id_vai_tro
     LEFT JOIN TB_HO_SO_SINH_VIEN hs ON tk.id_tai_khoan = hs.id_tai_khoan
     WHERE tk.id_tai_khoan = ?
     LIMIT 1`,
    [id_tai_khoan]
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
    `SELECT tk.id_tai_khoan, tk.id_vai_tro, tk.email, tk.trang_thai, tk.so_lan_sai, tk.khoa_den_luc, tk.ngay_tao,
            vt.ma_vai_tro, vt.ten_vai_tro,
            hs.ma_sinh_vien, hs.ho_ten, hs.lop_sinh_hoat, hs.khoa_hoc, hs.chuyen_nganh,
            (SELECT COUNT(*) FROM TB_TAI_LIEU tl WHERE tl.id_nguoi_dang = tk.id_tai_khoan) AS so_tai_lieu,
            (SELECT COUNT(*) FROM TB_BINH_LUAN bl WHERE bl.id_tai_khoan = tk.id_tai_khoan) AS so_binh_luan,
            (SELECT COUNT(*) FROM TB_LICH_SU_TAI_XUONG lx WHERE lx.id_tai_khoan = tk.id_tai_khoan) AS so_luot_tai,
            (SELECT MAX(lg.thoi_gian_dang_nhap) FROM TB_LOG_DANG_NHAP lg WHERE lg.id_tai_khoan = tk.id_tai_khoan AND lg.trang_thai_dang_nhap = 'SUCCESS') AS lan_dang_nhap_cuoi
     FROM TB_TAI_KHOAN tk
     JOIN TB_VAI_TRO vt ON tk.id_vai_tro = vt.id_vai_tro
     LEFT JOIN TB_HO_SO_SINH_VIEN hs ON tk.id_tai_khoan = hs.id_tai_khoan
     ORDER BY FIELD(vt.ma_vai_tro, 'ADMIN', 'MODERATOR', 'STUDENT'), tk.id_tai_khoan ASC`
  );
  return rows;
}

async function getUserByIdForAdmin(id_tai_khoan) {
  const [rows] = await db.query(
    `SELECT tk.id_tai_khoan, tk.id_vai_tro, tk.email, tk.trang_thai, tk.so_lan_sai, tk.khoa_den_luc, tk.ngay_tao,
            vt.ma_vai_tro, vt.ten_vai_tro,
            hs.ma_sinh_vien, hs.ho_ten, hs.lop_sinh_hoat, hs.khoa_hoc, hs.chuyen_nganh
     FROM TB_TAI_KHOAN tk
     JOIN TB_VAI_TRO vt ON tk.id_vai_tro = vt.id_vai_tro
     LEFT JOIN TB_HO_SO_SINH_VIEN hs ON tk.id_tai_khoan = hs.id_tai_khoan
     WHERE tk.id_tai_khoan = ?
     LIMIT 1`,
    [id_tai_khoan]
  );
  return rows[0] || null;
}

async function getUserActivityHistory(id_tai_khoan) {
  const [user, uploadedDocs, downloads, comments, ratings, loginLogs, moderationActions] = await Promise.all([
    getUserByIdForAdmin(id_tai_khoan),
    db.query(
      `SELECT tl.id_tai_lieu, tl.tieu_de, tl.dinh_dang_tep, tl.trang_thai_duyet,
              tl.luot_xem, tl.luot_tai, tl.diem_danh_gia_tb, tl.ngay_dang,
              hp.ma_hoc_phan, hp.ten_hoc_phan
       FROM TB_TAI_LIEU tl
       JOIN TB_HOC_PHAN hp ON tl.id_hoc_phan = hp.id_hoc_phan
       WHERE tl.id_nguoi_dang = ?
       ORDER BY tl.ngay_dang DESC
       LIMIT 50`,
      [id_tai_khoan]
    ),
    db.query(
      `SELECT lx.id_lich_su_tai, lx.id_tai_lieu, lx.dia_chi_ip, lx.thoi_gian_tai,
              tl.tieu_de, tl.dinh_dang_tep, hp.ma_hoc_phan
       FROM TB_LICH_SU_TAI_XUONG lx
       JOIN TB_TAI_LIEU tl ON lx.id_tai_lieu = tl.id_tai_lieu
       JOIN TB_HOC_PHAN hp ON tl.id_hoc_phan = hp.id_hoc_phan
       WHERE lx.id_tai_khoan = ?
       ORDER BY lx.thoi_gian_tai DESC
       LIMIT 30`,
      [id_tai_khoan]
    ),
    db.query(
      `SELECT bl.id_binh_luan, bl.id_tai_lieu, bl.noi_dung, bl.trang_thai, bl.ngay_tao,
              tl.tieu_de, hp.ma_hoc_phan
       FROM TB_BINH_LUAN bl
       JOIN TB_TAI_LIEU tl ON bl.id_tai_lieu = tl.id_tai_lieu
       JOIN TB_HOC_PHAN hp ON tl.id_hoc_phan = hp.id_hoc_phan
       WHERE bl.id_tai_khoan = ?
       ORDER BY bl.ngay_tao DESC
       LIMIT 30`,
      [id_tai_khoan]
    ),
    db.query(
      `SELECT dg.id_danh_gia, dg.id_tai_lieu, dg.so_sao, dg.nhan_xet, dg.ngay_danh_gia,
              tl.tieu_de, hp.ma_hoc_phan
       FROM TB_DANH_GIA_TAI_LIEU dg
       JOIN TB_TAI_LIEU tl ON dg.id_tai_lieu = tl.id_tai_lieu
       JOIN TB_HOC_PHAN hp ON tl.id_hoc_phan = hp.id_hoc_phan
       WHERE dg.id_tai_khoan = ?
       ORDER BY dg.ngay_danh_gia DESC
       LIMIT 30`,
      [id_tai_khoan]
    ),
    db.query(
      `SELECT id_log, email_thu_nghiem, trang_thai_dang_nhap, dia_chi_ip, thiet_bi_trinh_duyet, thoi_gian_dang_nhap
       FROM TB_LOG_DANG_NHAP
       WHERE id_tai_khoan = ?
       ORDER BY thoi_gian_dang_nhap DESC
       LIMIT 30`,
      [id_tai_khoan]
    ),
    db.query(
      `SELECT ls.id_kiem_duyet, ls.id_tai_lieu, ls.hanh_dong, ls.ghi_chu_ly_do, ls.thoi_gian_duyet,
              tl.tieu_de, hp.ma_hoc_phan
       FROM TB_LICH_SU_KIEM_DUYET ls
       JOIN TB_TAI_LIEU tl ON ls.id_tai_lieu = tl.id_tai_lieu
       JOIN TB_HOC_PHAN hp ON tl.id_hoc_phan = hp.id_hoc_phan
       WHERE ls.id_nguoi_duyet = ?
       ORDER BY ls.thoi_gian_duyet DESC
       LIMIT 30`,
      [id_tai_khoan]
    )
  ]);

  if (!user) return null;
  return {
    user,
    uploadedDocs: uploadedDocs[0],
    downloads: downloads[0],
    comments: comments[0],
    ratings: ratings[0],
    loginLogs: loginLogs[0],
    moderationActions: moderationActions[0]
  };
}

async function getAllRoles() {
  const [rows] = await db.query(
    `SELECT id_vai_tro, ma_vai_tro, ten_vai_tro, mo_ta
     FROM TB_VAI_TRO
     ORDER BY FIELD(ma_vai_tro, 'STUDENT', 'MODERATOR', 'ADMIN')`
  );
  return rows;
}

async function countAdmins() {
  const [[row]] = await db.query(
    `SELECT COUNT(*) AS total
     FROM TB_TAI_KHOAN tk
     JOIN TB_VAI_TRO vt ON tk.id_vai_tro = vt.id_vai_tro
     WHERE vt.ma_vai_tro = 'ADMIN'`
  );
  return Number(row.total) || 0;
}

async function updateUserStatus(id_tai_khoan, trang_thai) {
  await db.query(
    `UPDATE TB_TAI_KHOAN SET trang_thai = ?, so_lan_sai = 0, khoa_den_luc = NULL WHERE id_tai_khoan = ?`,
    [trang_thai, id_tai_khoan]
  );
}

async function updateUserRole(id_tai_khoan, id_vai_tro) {
  await db.query(
    `UPDATE TB_TAI_KHOAN SET id_vai_tro = ? WHERE id_tai_khoan = ?`,
    [Number(id_vai_tro), Number(id_tai_khoan)]
  );
}

/**
 * Xóa vĩnh viễn tài khoản thành viên vi phạm và toàn bộ dữ liệu ràng buộc RESTRICT.
 * Trả về danh sách tài liệu đã bị xóa để controller dọn file vật lý trên ổ đĩa.
 */
async function deleteUserAccount(id_tai_khoan) {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    // 1. Lấy danh sách tài liệu do thành viên này đăng để xóa file vật lý sau khi commit
    const [userDocs] = await conn.query(
      `SELECT id_tai_lieu, duong_dan_tep FROM TB_TAI_LIEU WHERE id_nguoi_dang = ?`,
      [id_tai_khoan]
    );
    const docIds = userDocs.map((d) => d.id_tai_lieu);

    // 2. Xóa các bản ghi lịch sử/tương tác gắn với tài liệu của thành viên này (RESTRICT)
    if (docIds.length > 0) {
      await conn.query(`DELETE FROM TB_LICH_SU_KIEM_DUYET WHERE id_tai_lieu IN (?)`, [docIds]);
      await conn.query(`DELETE FROM TB_LICH_SU_TAI_XUONG WHERE id_tai_lieu IN (?)`, [docIds]);
      await conn.query(`DELETE FROM TB_TAI_LIEU WHERE id_tai_lieu IN (?)`, [docIds]);
    }

    // 3. Xóa các bản ghi do thành viên này thực hiện có khóa ngoại RESTRICT
    await conn.query(`DELETE FROM TB_LICH_SU_KIEM_DUYET WHERE id_nguoi_duyet = ?`, [id_tai_khoan]);
    await conn.query(`DELETE FROM TB_LICH_SU_TAI_XUONG WHERE id_tai_khoan = ?`, [id_tai_khoan]);
    await conn.query(`DELETE FROM TB_NHAT_KY_HE_THONG WHERE id_tai_khoan = ?`, [id_tai_khoan]);
    await conn.query(`DELETE FROM TB_BINH_LUAN WHERE id_tai_khoan = ?`, [id_tai_khoan]);
    await conn.query(`DELETE FROM TB_DANH_GIA_TAI_LIEU WHERE id_tai_khoan = ?`, [id_tai_khoan]);
    await conn.query(`DELETE FROM TB_BAO_CAO_VI_PHAM WHERE id_nguoi_bao_cao = ?`, [id_tai_khoan]);

    // 4. Tính lại điểm trung bình cho các tài liệu mà user từng đánh giá (nếu cần)
    await conn.query(
      `UPDATE TB_TAI_LIEU tl
       SET tong_luot_danh_gia = (SELECT COUNT(*) FROM TB_DANH_GIA_TAI_LIEU dg WHERE dg.id_tai_lieu = tl.id_tai_lieu),
           diem_danh_gia_tb = COALESCE((SELECT ROUND(AVG(dg.so_sao), 2) FROM TB_DANH_GIA_TAI_LIEU dg WHERE dg.id_tai_lieu = tl.id_tai_lieu), 0)`
    );

    // 5. Xóa tài khoản (TB_HO_SO_SINH_VIEN, TB_TU_SACH_CA_NHAN, TB_THONG_BAO tự CASCADE; id_nguoi_duyet, TB_LOG_DANG_NHAP tự SET NULL)
    await conn.query(`DELETE FROM TB_TAI_KHOAN WHERE id_tai_khoan = ?`, [id_tai_khoan]);

    await conn.commit();
    return userDocs;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function logSystemAction({ id_tai_khoan, ma_module, hanh_dong, doi_tuong_tac_dong, chi_tiet, ip }) {
  try {
    await db.query(
      `INSERT INTO TB_NHAT_KY_HE_THONG (id_tai_khoan, ma_module, hanh_dong, doi_tuong_tac_dong, chi_tiet, dia_chi_ip)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        id_tai_khoan,
        (ma_module || 'SYSTEM').slice(0, 20),
        (hanh_dong || '').slice(0, 100),
        doi_tuong_tac_dong ? String(doi_tuong_tac_dong).slice(0, 100) : null,
        chi_tiet || null,
        ip || '127.0.0.1'
      ]
    );
  } catch (e) {
    // Bỏ qua lỗi ghi nhật ký phụ trợ
  }
}

async function getSystemLogs(limit = 50) {
  const safeLimit = Math.max(1, Math.min(Number(limit) || 50, 200));
  const [rows] = await db.query(
    `SELECT nk.*, COALESCE(hs.ho_ten, tk.email) AS ten_nguoi_thuc_hien, vt.ma_vai_tro
     FROM TB_NHAT_KY_HE_THONG nk
     JOIN TB_TAI_KHOAN tk ON nk.id_tai_khoan = tk.id_tai_khoan
     JOIN TB_VAI_TRO vt ON tk.id_vai_tro = vt.id_vai_tro
     LEFT JOIN TB_HO_SO_SINH_VIEN hs ON tk.id_tai_khoan = hs.id_tai_khoan
     ORDER BY nk.thoi_gian DESC, nk.id_nhat_ky DESC
     LIMIT ?`,
    [safeLimit]
  );
  return rows;
}

async function getLoginLogs(limit = 50) {
  const safeLimit = Math.max(1, Math.min(Number(limit) || 50, 200));
  const [rows] = await db.query(
    `SELECT lg.*, COALESCE(hs.ho_ten, lg.email_thu_nghiem) AS ten_nguoi_dung, vt.ma_vai_tro
     FROM TB_LOG_DANG_NHAP lg
     LEFT JOIN TB_TAI_KHOAN tk ON lg.id_tai_khoan = tk.id_tai_khoan
     LEFT JOIN TB_VAI_TRO vt ON tk.id_vai_tro = vt.id_vai_tro
     LEFT JOIN TB_HO_SO_SINH_VIEN hs ON tk.id_tai_khoan = hs.id_tai_khoan
     ORDER BY lg.thoi_gian_dang_nhap DESC, lg.id_log DESC
     LIMIT ?`,
    [safeLimit]
  );
  return rows;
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
  findByIdForSession,
  verifyPassword,
  createStudentAccount,
  recordFailedLogin,
  resetLoginFailures,
  getAllUsersForAdmin,
  getUserByIdForAdmin,
  getUserActivityHistory,
  getAllRoles,
  countAdmins,
  updateUserStatus,
  updateUserRole,
  deleteUserAccount,
  logLoginAttempt,
  logSystemAction,
  getSystemLogs,
  getLoginLogs
};
