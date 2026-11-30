const db = require('../config/db');

async function searchDocuments({ q, id_hoc_phan, id_loai, currentUser }) {
  const conditions = [];
  const params = [];

  if (currentUser && (currentUser.ma_vai_tro === 'ADMIN' || currentUser.ma_vai_tro === 'MODERATOR')) {
    conditions.push(`tl.trang_thai_duyet IN ('APPROVED', 'PENDING')`);
  } else if (currentUser) {
    conditions.push(`(tl.trang_thai_duyet = 'APPROVED' OR (tl.trang_thai_duyet = 'PENDING' AND tl.id_nguoi_dang = ?))`);
    params.push(currentUser.id_tai_khoan);
  } else {
    conditions.push(`tl.trang_thai_duyet = 'APPROVED'`);
  }

  if (q && q.trim() !== '') {
    const keyword = `%${q.trim()}%`;
    conditions.push(`(tl.tieu_de LIKE ? OR tl.mo_ta LIKE ? OR hp.ma_hoc_phan LIKE ? OR hp.ten_hoc_phan LIKE ?)`);
    params.push(keyword, keyword, keyword, keyword);
  }

  if (id_hoc_phan) {
    conditions.push(`tl.id_hoc_phan = ?`);
    params.push(Number(id_hoc_phan));
  }

  if (id_loai) {
    conditions.push(`tl.id_loai = ?`);
    params.push(Number(id_loai));
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const [rows] = await db.query(
    `SELECT tl.*,
            hp.ma_hoc_phan, hp.ten_hoc_phan,
            ltl.ten_loai, ltl.ma_loai,
            COALESCE(hs.ho_ten, tk.email) AS ten_nguoi_dang,
            hs.lop_sinh_hoat
     FROM TB_TAI_LIEU tl
     JOIN TB_HOC_PHAN hp ON tl.id_hoc_phan = hp.id_hoc_phan
     JOIN TB_LOAI_TAI_LIEU ltl ON tl.id_loai = ltl.id_loai
     JOIN TB_TAI_KHOAN tk ON tl.id_nguoi_dang = tk.id_tai_khoan
     LEFT JOIN TB_HO_SO_SINH_VIEN hs ON tk.id_tai_khoan = hs.id_tai_khoan
     ${whereClause}
     ORDER BY tl.ngay_dang DESC`,
    params
  );
  return rows;
}

async function getDocumentById(id) {
  const [rows] = await db.query(
    `SELECT tl.*,
            hp.ma_hoc_phan, hp.ten_hoc_phan, hp.so_tin_chi,
            hk.ten_hoc_ky,
            ltl.ten_loai, ltl.ma_loai,
            COALESCE(hs.ho_ten, tk.email) AS ten_nguoi_dang,
            hs.ma_sinh_vien, hs.lop_sinh_hoat,
            COALESCE(hs_duyet.ho_ten, tk_duyet.email) AS ten_nguoi_duyet
     FROM TB_TAI_LIEU tl
     JOIN TB_HOC_PHAN hp ON tl.id_hoc_phan = hp.id_hoc_phan
     JOIN TB_HOC_KY hk ON hp.id_hoc_ky = hk.id_hoc_ky
     JOIN TB_LOAI_TAI_LIEU ltl ON tl.id_loai = ltl.id_loai
     JOIN TB_TAI_KHOAN tk ON tl.id_nguoi_dang = tk.id_tai_khoan
     LEFT JOIN TB_HO_SO_SINH_VIEN hs ON tk.id_tai_khoan = hs.id_tai_khoan
     LEFT JOIN TB_TAI_KHOAN tk_duyet ON tl.id_nguoi_duyet = tk_duyet.id_tai_khoan
     LEFT JOIN TB_HO_SO_SINH_VIEN hs_duyet ON tk_duyet.id_tai_khoan = hs_duyet.id_tai_khoan
     WHERE tl.id_tai_lieu = ?
     LIMIT 1`,
    [id]
  );
  return rows[0] || null;
}

async function incrementViews(id) {
  await db.query(`UPDATE TB_TAI_LIEU SET luot_xem = luot_xem + 1 WHERE id_tai_lieu = ?`, [id]);
}

async function recordDownload(id_tai_lieu, id_tai_khoan, ip) {
  await db.query(`UPDATE TB_TAI_LIEU SET luot_tai = luot_tai + 1 WHERE id_tai_lieu = ?`, [id_tai_lieu]);
  if (id_tai_khoan) {
    await db.query(
      `INSERT INTO TB_LICH_SU_TAI_XUONG (id_tai_lieu, id_tai_khoan, dia_chi_ip) VALUES (?, ?, ?)`,
      [id_tai_lieu, id_tai_khoan, ip || '127.0.0.1']
    );
  }
}

async function createDocument({ id_hoc_phan, id_loai, id_nguoi_dang, isStaff, tieu_de, mo_ta, duong_dan_tep, dinh_dang_tep, dung_luong_byte }) {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const trang_thai_duyet = isStaff ? 'APPROVED' : 'PENDING';
    const id_nguoi_duyet = isStaff ? id_nguoi_dang : null;
    const ngay_duyet = isStaff ? new Date() : null;

    const [resDoc] = await conn.query(
      `INSERT INTO TB_TAI_LIEU (
         id_hoc_phan, id_loai, id_nguoi_dang, id_nguoi_duyet,
         tieu_de, mo_ta, duong_dan_tep, dinh_dang_tep, dung_luong_byte,
         trang_thai_duyet, ngay_duyet
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        Number(id_hoc_phan),
        Number(id_loai),
        id_nguoi_dang,
        id_nguoi_duyet,
        tieu_de.trim(),
        mo_ta ? mo_ta.trim() : null,
        duong_dan_tep,
        dinh_dang_tep.toUpperCase(),
        dung_luong_byte,
        trang_thai_duyet,
        ngay_duyet
      ]
    );

    const id_tai_lieu = resDoc.insertId;

    await conn.query(
      `INSERT INTO TB_PHIEN_BAN_TAI_LIEU (id_tai_lieu, so_phien_ban, duong_dan_tep, dung_luong_byte, ghi_chu_cap_nhat)
       VALUES (?, 1, ?, ?, ?)`,
      [id_tai_lieu, duong_dan_tep, dung_luong_byte, 'Tải lên phiên bản đầu tiên']
    );

    await conn.commit();
    return { id_tai_lieu, trang_thai_duyet };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function getComments(id_tai_lieu) {
  const [rows] = await db.query(
    `SELECT bl.*, COALESCE(hs.ho_ten, tk.email) AS ho_ten, hs.lop_sinh_hoat, vt.ma_vai_tro
     FROM TB_BINH_LUAN bl
     JOIN TB_TAI_KHOAN tk ON bl.id_tai_khoan = tk.id_tai_khoan
     JOIN TB_VAI_TRO vt ON tk.id_vai_tro = vt.id_vai_tro
     LEFT JOIN TB_HO_SO_SINH_VIEN hs ON tk.id_tai_khoan = hs.id_tai_khoan
     WHERE bl.id_tai_lieu = ? AND bl.trang_thai = 1
     ORDER BY bl.ngay_tao DESC`,
    [id_tai_lieu]
  );
  return rows;
}

async function addComment({ id_tai_lieu, id_tai_khoan, noi_dung }) {
  await db.query(
    `INSERT INTO TB_BINH_LUAN (id_tai_lieu, id_tai_khoan, noi_dung) VALUES (?, ?, ?)`,
    [id_tai_lieu, id_tai_khoan, noi_dung.trim()]
  );
}

async function rateDocument({ id_tai_lieu, id_tai_khoan, so_sao, nhan_xet }) {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query(
      `INSERT INTO TB_DANH_GIA_TAI_LIEU (id_tai_lieu, id_tai_khoan, so_sao, nhan_xet)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE so_sao = VALUES(so_sao), nhan_xet = VALUES(nhan_xet)`,
      [id_tai_lieu, id_tai_khoan, Number(so_sao), nhan_xet || null]
    );

    const [stats] = await conn.query(
      `SELECT COUNT(*) AS tong, COALESCE(AVG(so_sao), 0) AS tb
       FROM TB_DANH_GIA_TAI_LIEU WHERE id_tai_lieu = ?`,
      [id_tai_lieu]
    );

    await conn.query(
      `UPDATE TB_TAI_LIEU
       SET diem_danh_gia_tb = ?, tong_luot_danh_gia = ?
       WHERE id_tai_lieu = ?`,
      [Number(stats[0].tb).toFixed(2), stats[0].tong, id_tai_lieu]
    );

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function isBookmarked(id_tai_khoan, id_tai_lieu) {
  if (!id_tai_khoan) return false;
  const [rows] = await db.query(
    `SELECT id_tu_sach FROM TB_TU_SACH_CA_NHAN WHERE id_tai_khoan = ? AND id_tai_lieu = ? LIMIT 1`,
    [id_tai_khoan, id_tai_lieu]
  );
  return rows.length > 0;
}

async function toggleBookmark(id_tai_khoan, id_tai_lieu, ghi_chu_on_tap) {
  const exists = await isBookmarked(id_tai_khoan, id_tai_lieu);
  if (exists) {
    await db.query(`DELETE FROM TB_TU_SACH_CA_NHAN WHERE id_tai_khoan = ? AND id_tai_lieu = ?`, [id_tai_khoan, id_tai_lieu]);
    return false;
  } else {
    await db.query(
      `INSERT INTO TB_TU_SACH_CA_NHAN (id_tai_khoan, id_tai_lieu, ghi_chu_on_tap) VALUES (?, ?, ?)`,
      [id_tai_khoan, id_tai_lieu, ghi_chu_on_tap || 'Tài liệu ôn tập học phần']
    );
    return true;
  }
}

async function getUserBookshelf(id_tai_khoan) {
  const [rows] = await db.query(
    `SELECT ts.id_tu_sach, ts.ghi_chu_on_tap, ts.ngay_luu,
            tl.id_tai_lieu, tl.tieu_de, tl.dinh_dang_tep, tl.luot_tai, tl.diem_danh_gia_tb,
            hp.ma_hoc_phan, hp.ten_hoc_phan, ltl.ten_loai
     FROM TB_TU_SACH_CA_NHAN ts
     JOIN TB_TAI_LIEU tl ON ts.id_tai_lieu = tl.id_tai_lieu
     JOIN TB_HOC_PHAN hp ON tl.id_hoc_phan = hp.id_hoc_phan
     JOIN TB_LOAI_TAI_LIEU ltl ON tl.id_loai = ltl.id_loai
     WHERE ts.id_tai_khoan = ?
     ORDER BY ts.ngay_luu DESC`,
    [id_tai_khoan]
  );
  return rows;
}

async function getAllDocumentsForAdmin() {
  const [rows] = await db.query(
    `SELECT tl.*,
            hp.ma_hoc_phan, hp.ten_hoc_phan,
            ltl.ten_loai,
            COALESCE(hs.ho_ten, tk.email) AS ten_nguoi_dang
     FROM TB_TAI_LIEU tl
     JOIN TB_HOC_PHAN hp ON tl.id_hoc_phan = hp.id_hoc_phan
     JOIN TB_LOAI_TAI_LIEU ltl ON tl.id_loai = ltl.id_loai
     JOIN TB_TAI_KHOAN tk ON tl.id_nguoi_dang = tk.id_tai_khoan
     LEFT JOIN TB_HO_SO_SINH_VIEN hs ON tk.id_tai_khoan = hs.id_tai_khoan
     ORDER BY FIELD(tl.trang_thai_duyet, 'PENDING', 'APPROVED', 'REJECTED', 'HIDDEN'), tl.ngay_dang DESC`
  );
  return rows;
}

async function moderateDocument({ id_tai_lieu, id_nguoi_duyet, hanh_dong, ghi_chu_ly_do }) {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query(
      `UPDATE TB_TAI_LIEU
       SET trang_thai_duyet = ?, id_nguoi_duyet = ?, ngay_duyet = NOW(),
           ly_do_tu_choi = ?
       WHERE id_tai_lieu = ?`,
      [hanh_dong, id_nguoi_duyet, hanh_dong === 'REJECTED' ? (ghi_chu_ly_do || 'Chưa đạt yêu cầu học liệu') : null, id_tai_lieu]
    );

    await conn.query(
      `INSERT INTO TB_LICH_SU_KIEM_DUYET (id_tai_lieu, id_nguoi_duyet, hanh_dong, ghi_chu_ly_do)
       VALUES (?, ?, ?, ?)`,
      [id_tai_lieu, id_nguoi_duyet, hanh_dong, ghi_chu_ly_do || `Thực hiện ${hanh_dong} trên hệ thống`]
    );

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function deleteDocumentById(id_tai_lieu) {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    // Xóa các bảng có ON DELETE RESTRICT trước để tránh lỗi khóa ngoại MySQL
    await conn.query(`DELETE FROM TB_LICH_SU_KIEM_DUYET WHERE id_tai_lieu = ?`, [id_tai_lieu]);
    await conn.query(`DELETE FROM TB_LICH_SU_TAI_XUONG WHERE id_tai_lieu = ?`, [id_tai_lieu]);
    await conn.query(`DELETE FROM TB_TAI_LIEU WHERE id_tai_lieu = ?`, [id_tai_lieu]);
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function getSystemStats() {
  const [[docs]] = await db.query(`SELECT COUNT(*) AS total, SUM(trang_thai_duyet = 'PENDING') AS pending, COALESCE(SUM(luot_tai), 0) AS downloads FROM TB_TAI_LIEU`);
  const [[users]] = await db.query(`SELECT COUNT(*) AS total FROM TB_TAI_KHOAN`);
  const [[courses]] = await db.query(`SELECT COUNT(*) AS total FROM TB_HOC_PHAN`);
  return {
    totalDocs: docs.total || 0,
    pendingDocs: docs.pending || 0,
    totalDownloads: docs.downloads || 0,
    totalUsers: users.total || 0,
    totalCourses: courses.total || 0
  };
}

module.exports = {
  searchDocuments,
  getDocumentById,
  incrementViews,
  recordDownload,
  createDocument,
  getComments,
  addComment,
  rateDocument,
  isBookmarked,
  toggleBookmark,
  getUserBookshelf,
  getAllDocumentsForAdmin,
  moderateDocument,
  deleteDocumentById,
  getSystemStats
};
