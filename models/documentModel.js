const db = require('../config/db');
const { parsePositiveInt } = require('../utils/validators');

function canViewDocument(doc, currentUser) {
  if (!doc) return false;
  if (doc.trang_thai_duyet === 'APPROVED') return true;
  if (!currentUser) return false;
  if (currentUser.ma_vai_tro === 'ADMIN' || currentUser.ma_vai_tro === 'MODERATOR') return true;
  return Number(doc.id_nguoi_dang) === Number(currentUser.id_tai_khoan);
}

function buildSearchWhere({ q, id_hoc_phan, id_loai, dinh_dang, currentUser }) {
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

  const courseId = parsePositiveInt(id_hoc_phan);
  if (courseId) {
    conditions.push(`tl.id_hoc_phan = ?`);
    params.push(courseId);
  }

  const typeId = parsePositiveInt(id_loai);
  if (typeId) {
    conditions.push(`tl.id_loai = ?`);
    params.push(typeId);
  }

  if (dinh_dang && dinh_dang.trim() !== '') {
    const fmt = dinh_dang.trim().toUpperCase();
    if (fmt === 'PPTX') {
      conditions.push(`tl.dinh_dang_tep IN ('PPTX', 'PPT')`);
    } else if (fmt === 'DOCX') {
      conditions.push(`tl.dinh_dang_tep IN ('DOCX', 'DOC')`);
    } else if (fmt === 'OTHER') {
      conditions.push(`tl.dinh_dang_tep NOT IN ('PDF', 'PPTX', 'PPT', 'DOCX', 'DOC')`);
    } else {
      conditions.push(`tl.dinh_dang_tep = ?`);
      params.push(fmt);
    }
  }

  return {
    whereClause: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '',
    params
  };
}

const SORT_MAP = {
  newest: 'tl.ngay_dang DESC',
  downloads: 'tl.luot_tai DESC, tl.ngay_dang DESC',
  views: 'tl.luot_xem DESC, tl.ngay_dang DESC',
  rating: 'tl.diem_danh_gia_tb DESC, tl.tong_luot_danh_gia DESC, tl.ngay_dang DESC'
};

async function searchDocuments({ q, id_hoc_phan, id_loai, dinh_dang, sort = 'newest', currentUser, page = 1, limit = 12 }) {
  const { whereClause, params } = buildSearchWhere({ q, id_hoc_phan, id_loai, dinh_dang, currentUser });
  const orderBy = SORT_MAP[sort] || SORT_MAP.newest;
  const safeLimit = Math.max(1, Math.min(Number(limit) || 12, 48));
  const safePage = parsePositiveInt(page) || 1;
  const offset = (safePage - 1) * safeLimit;

  const [[countRow]] = await db.query(
    `SELECT COUNT(*) AS total
     FROM TB_TAI_LIEU tl
     JOIN TB_HOC_PHAN hp ON tl.id_hoc_phan = hp.id_hoc_phan
     JOIN TB_LOAI_TAI_LIEU ltl ON tl.id_loai = ltl.id_loai
     ${whereClause}`,
    params
  );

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
     ORDER BY ${orderBy}
     LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );

  const totalItems = Number(countRow.total) || 0;
  return {
    rows,
    totalItems,
    page: safePage,
    limit: safeLimit,
    totalPages: Math.max(1, Math.ceil(totalItems / safeLimit))
  };
}

async function getDocumentById(id) {
  const docId = parsePositiveInt(id);
  if (!docId) return null;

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
    [docId]
  );
  return rows[0] || null;
}

async function getTagsForDocument(id_tai_lieu) {
  const [rows] = await db.query(
    `SELECT t.id_the, t.ten_the, t.slug_the
     FROM TB_TAI_LIEU_THE tlt
     JOIN TB_THE_TU_KHOA t ON tlt.id_the = t.id_the
     WHERE tlt.id_tai_lieu = ?
     ORDER BY t.ten_the ASC`,
    [id_tai_lieu]
  );
  return rows;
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

function toSlug(text) {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

async function attachTags(conn, id_tai_lieu, rawTags) {
  if (!rawTags || !rawTags.trim()) return;
  const tagNames = [...new Set(rawTags.split(',').map((s) => s.trim()).filter(Boolean))].slice(0, 6);
  for (const rawName of tagNames) {
    const tenThe = rawName.slice(0, 30);
    const slugThe = toSlug(tenThe);
    if (!slugThe) continue;

    const [existing] = await conn.query(
      `SELECT id_the FROM TB_THE_TU_KHOA WHERE slug_the = ? OR ten_the = ? LIMIT 1`,
      [slugThe, tenThe]
    );
    let idThe;
    if (existing.length > 0) {
      idThe = existing[0].id_the;
    } else {
      const [ins] = await conn.query(
        `INSERT INTO TB_THE_TU_KHOA (ten_the, slug_the) VALUES (?, ?)`,
        [tenThe, slugThe]
      );
      idThe = ins.insertId;
    }
    await conn.query(
      `INSERT IGNORE INTO TB_TAI_LIEU_THE (id_tai_lieu, id_the) VALUES (?, ?)`,
      [id_tai_lieu, idThe]
    );
  }
}

async function createDocument({ id_hoc_phan, id_loai, id_nguoi_dang, isStaff, tieu_de, mo_ta, tu_khoa, duong_dan_tep, dinh_dang_tep, dung_luong_byte }) {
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

    await attachTags(conn, id_tai_lieu, tu_khoa);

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

async function getRatings(id_tai_lieu) {
  const [rows] = await db.query(
    `SELECT dg.*, COALESCE(hs.ho_ten, tk.email) AS ho_ten, hs.lop_sinh_hoat
     FROM TB_DANH_GIA_TAI_LIEU dg
     JOIN TB_TAI_KHOAN tk ON dg.id_tai_khoan = tk.id_tai_khoan
     LEFT JOIN TB_HO_SO_SINH_VIEN hs ON tk.id_tai_khoan = hs.id_tai_khoan
     WHERE dg.id_tai_lieu = ?
     ORDER BY COALESCE(dg.ngay_cap_nhat, dg.ngay_danh_gia) DESC`,
    [id_tai_lieu]
  );
  return rows;
}

async function getUserRating(id_tai_khoan, id_tai_lieu) {
  if (!id_tai_khoan) return null;
  const [rows] = await db.query(
    `SELECT so_sao, nhan_xet FROM TB_DANH_GIA_TAI_LIEU WHERE id_tai_khoan = ? AND id_tai_lieu = ? LIMIT 1`,
    [id_tai_khoan, id_tai_lieu]
  );
  return rows[0] || null;
}

async function rateDocument({ id_tai_lieu, id_tai_khoan, so_sao, nhan_xet }) {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query(
      `INSERT INTO TB_DANH_GIA_TAI_LIEU (id_tai_lieu, id_tai_khoan, so_sao, nhan_xet)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE so_sao = VALUES(so_sao), nhan_xet = VALUES(nhan_xet)`,
      [id_tai_lieu, id_tai_khoan, Number(so_sao), nhan_xet ? nhan_xet.trim() : null]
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
  }
  await db.query(
    `INSERT INTO TB_TU_SACH_CA_NHAN (id_tai_khoan, id_tai_lieu, ghi_chu_on_tap) VALUES (?, ?, ?)`,
    [id_tai_khoan, id_tai_lieu, (ghi_chu_on_tap && ghi_chu_on_tap.trim()) || 'Tài liệu ôn tập học phần']
  );
  return true;
}

async function updateBookmarkNote(id_tai_khoan, id_tai_lieu, ghi_chu_on_tap) {
  await db.query(
    `UPDATE TB_TU_SACH_CA_NHAN SET ghi_chu_on_tap = ? WHERE id_tai_khoan = ? AND id_tai_lieu = ?`,
    [(ghi_chu_on_tap || '').trim().slice(0, 255), id_tai_khoan, id_tai_lieu]
  );
}

async function getUserBookshelf(id_tai_khoan) {
  const [rows] = await db.query(
    `SELECT ts.id_tu_sach, ts.ghi_chu_on_tap, ts.ngay_luu,
            tl.id_tai_lieu, tl.tieu_de, tl.dinh_dang_tep, tl.luot_tai, tl.luot_xem, tl.diem_danh_gia_tb,
            hp.ma_hoc_phan, hp.ten_hoc_phan, ltl.ten_loai
     FROM TB_TU_SACH_CA_NHAN ts
     JOIN TB_TAI_LIEU tl ON ts.id_tai_lieu = tl.id_tai_lieu
     JOIN TB_HOC_PHAN hp ON tl.id_hoc_phan = hp.id_hoc_phan
     JOIN TB_LOAI_TAI_LIEU ltl ON tl.id_loai = ltl.id_loai
     WHERE ts.id_tai_khoan = ? AND tl.trang_thai_duyet = 'APPROVED'
     ORDER BY ts.ngay_luu DESC`,
    [id_tai_khoan]
  );
  return rows;
}

async function getAllDocumentsForAdmin(statusFilter = '') {
  const params = [];
  let where = '';
  if (statusFilter && ['PENDING', 'APPROVED', 'REJECTED', 'HIDDEN'].includes(statusFilter)) {
    where = 'WHERE tl.trang_thai_duyet = ?';
    params.push(statusFilter);
  }
  const [rows] = await db.query(
    `SELECT tl.*,
            hp.ma_hoc_phan, hp.ten_hoc_phan,
            ltl.ten_loai,
            COALESCE(hs.ho_ten, tk.email) AS ten_nguoi_dang,
            hs.lop_sinh_hoat
     FROM TB_TAI_LIEU tl
     JOIN TB_HOC_PHAN hp ON tl.id_hoc_phan = hp.id_hoc_phan
     JOIN TB_LOAI_TAI_LIEU ltl ON tl.id_loai = ltl.id_loai
     JOIN TB_TAI_KHOAN tk ON tl.id_nguoi_dang = tk.id_tai_khoan
     LEFT JOIN TB_HO_SO_SINH_VIEN hs ON tk.id_tai_khoan = hs.id_tai_khoan
     ${where}
     ORDER BY FIELD(tl.trang_thai_duyet, 'PENDING', 'APPROVED', 'REJECTED', 'HIDDEN'), tl.ngay_dang DESC`,
    params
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
      [
        hanh_dong,
        id_nguoi_duyet,
        hanh_dong === 'REJECTED' ? (ghi_chu_ly_do || 'Chưa đạt yêu cầu học liệu') : null,
        id_tai_lieu
      ]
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
  const [[docs]] = await db.query(
    `SELECT COUNT(*) AS total,
            SUM(trang_thai_duyet = 'APPROVED') AS approved,
            SUM(trang_thai_duyet = 'PENDING') AS pending,
            SUM(trang_thai_duyet = 'REJECTED') AS rejected,
            SUM(trang_thai_duyet = 'HIDDEN') AS hidden,
            COALESCE(SUM(luot_tai), 0) AS downloads,
            COALESCE(SUM(luot_xem), 0) AS views
     FROM TB_TAI_LIEU`
  );
  const [[users]] = await db.query(`SELECT COUNT(*) AS total FROM TB_TAI_KHOAN`);
  const [[students]] = await db.query(
    `SELECT COUNT(*) AS total
     FROM TB_TAI_KHOAN tk
     JOIN TB_VAI_TRO vt ON tk.id_vai_tro = vt.id_vai_tro
     WHERE vt.ma_vai_tro = 'STUDENT'`
  );
  const [[courses]] = await db.query(`SELECT COUNT(*) AS total FROM TB_HOC_PHAN WHERE trang_thai = 1`);
  const [[comments]] = await db.query(
    `SELECT COUNT(*) AS total,
            SUM(trang_thai = 1) AS active,
            SUM(trang_thai = 0) AS hidden
     FROM TB_BINH_LUAN`
  );
  return {
    totalDocs: Number(docs.total) || 0,
    approvedDocs: Number(docs.approved) || 0,
    pendingDocs: Number(docs.pending) || 0,
    rejectedDocs: Number(docs.rejected) || 0,
    hiddenDocs: Number(docs.hidden) || 0,
    totalDownloads: Number(docs.downloads) || 0,
    totalViews: Number(docs.views) || 0,
    totalUsers: Number(users.total) || 0,
    totalStudents: Number(students.total) || 0,
    totalCourses: Number(courses.total) || 0,
    totalComments: Number(comments.total) || 0,
    activeComments: Number(comments.active) || 0,
    hiddenComments: Number(comments.hidden) || 0
  };
}

async function getPublicStatsDetail(type) {
  if (type === 'documents') {
    const [[summary]] = await db.query(
      `SELECT COUNT(*) AS approvedDocs,
              COALESCE(SUM(dung_luong_byte), 0) AS totalBytes,
              COALESCE(AVG(NULLIF(diem_danh_gia_tb, 0)), 0) AS avgRating
       FROM TB_TAI_LIEU
       WHERE trang_thai_duyet = 'APPROVED'`
    );
    const [byFormat] = await db.query(
      `SELECT UPPER(dinh_dang_tep) AS dinh_dang, COUNT(*) AS so_luong
       FROM TB_TAI_LIEU
       WHERE trang_thai_duyet = 'APPROVED'
       GROUP BY UPPER(dinh_dang_tep)
       ORDER BY so_luong DESC`
    );
    const [byType] = await db.query(
      `SELECT ltl.id_loai, ltl.ten_loai, COUNT(tl.id_tai_lieu) AS so_luong
       FROM TB_LOAI_TAI_LIEU ltl
       LEFT JOIN TB_TAI_LIEU tl ON tl.id_loai = ltl.id_loai AND tl.trang_thai_duyet = 'APPROVED'
       WHERE ltl.trang_thai = 1
       GROUP BY ltl.id_loai, ltl.ten_loai
       ORDER BY so_luong DESC, ltl.id_loai ASC`
    );
    const [recentDocs] = await db.query(
      `SELECT tl.id_tai_lieu, tl.tieu_de, tl.dinh_dang_tep, tl.luot_xem, tl.luot_tai,
              tl.diem_danh_gia_tb, tl.ngay_dang,
              hp.ma_hoc_phan, hp.ten_hoc_phan, ltl.ten_loai
       FROM TB_TAI_LIEU tl
       JOIN TB_HOC_PHAN hp ON tl.id_hoc_phan = hp.id_hoc_phan
       JOIN TB_LOAI_TAI_LIEU ltl ON tl.id_loai = ltl.id_loai
       WHERE tl.trang_thai_duyet = 'APPROVED'
       ORDER BY tl.ngay_dang DESC
       LIMIT 10`
    );
    return {
      summary: {
        approvedDocs: Number(summary.approvedDocs) || 0,
        totalBytes: Number(summary.totalBytes) || 0,
        avgRating: Number(summary.avgRating) || 0
      },
      byFormat,
      byType,
      recentDocs
    };
  }

  if (type === 'courses') {
    const [courses] = await db.query(
      `SELECT hp.id_hoc_phan, hp.ma_hoc_phan, hp.ten_hoc_phan, hp.so_tin_chi, hp.mo_ta,
              hk.ten_hoc_ky, hk.nam_hoc,
              COUNT(tl.id_tai_lieu) AS so_tai_lieu,
              COALESCE(SUM(tl.luot_tai), 0) AS tong_luot_tai,
              COALESCE(SUM(tl.luot_xem), 0) AS tong_luot_xem
       FROM TB_HOC_PHAN hp
       JOIN TB_HOC_KY hk ON hp.id_hoc_ky = hk.id_hoc_ky
       LEFT JOIN TB_TAI_LIEU tl ON tl.id_hoc_phan = hp.id_hoc_phan AND tl.trang_thai_duyet = 'APPROVED'
       WHERE hp.trang_thai = 1
       GROUP BY hp.id_hoc_phan, hp.ma_hoc_phan, hp.ten_hoc_phan, hp.so_tin_chi, hp.mo_ta, hk.ten_hoc_ky, hk.nam_hoc
       ORDER BY so_tai_lieu DESC, hp.ma_hoc_phan ASC`
    );
    return { courses };
  }

  if (type === 'downloads') {
    const [[summary]] = await db.query(
      `SELECT COALESCE(SUM(luot_tai), 0) AS totalDownloads,
              COALESCE(SUM(luot_xem), 0) AS totalViews,
              COUNT(*) AS approvedDocs
       FROM TB_TAI_LIEU
       WHERE trang_thai_duyet = 'APPROVED'`
    );
    const [topDocuments] = await db.query(
      `SELECT tl.id_tai_lieu, tl.tieu_de, tl.dinh_dang_tep, tl.luot_tai, tl.luot_xem, tl.diem_danh_gia_tb,
              hp.ma_hoc_phan, hp.ten_hoc_phan,
              COALESCE(hs.ho_ten, tk.email) AS ten_nguoi_dang
       FROM TB_TAI_LIEU tl
       JOIN TB_HOC_PHAN hp ON tl.id_hoc_phan = hp.id_hoc_phan
       JOIN TB_TAI_KHOAN tk ON tl.id_nguoi_dang = tk.id_tai_khoan
       LEFT JOIN TB_HO_SO_SINH_VIEN hs ON tk.id_tai_khoan = hs.id_tai_khoan
       WHERE tl.trang_thai_duyet = 'APPROVED'
       ORDER BY tl.luot_tai DESC, tl.luot_xem DESC
       LIMIT 10`
    );
    const [byCourse] = await db.query(
      `SELECT hp.id_hoc_phan, hp.ma_hoc_phan, hp.ten_hoc_phan,
              COUNT(tl.id_tai_lieu) AS so_tai_lieu,
              COALESCE(SUM(tl.luot_tai), 0) AS tong_luot_tai
       FROM TB_HOC_PHAN hp
       JOIN TB_TAI_LIEU tl ON tl.id_hoc_phan = hp.id_hoc_phan AND tl.trang_thai_duyet = 'APPROVED'
       GROUP BY hp.id_hoc_phan, hp.ma_hoc_phan, hp.ten_hoc_phan
       HAVING tong_luot_tai > 0
       ORDER BY tong_luot_tai DESC
       LIMIT 8`
    );
    return {
      summary: {
        totalDownloads: Number(summary.totalDownloads) || 0,
        totalViews: Number(summary.totalViews) || 0,
        approvedDocs: Number(summary.approvedDocs) || 0
      },
      topDocuments,
      byCourse
    };
  }

  if (type === 'members') {
    const [byRole] = await db.query(
      `SELECT vt.ma_vai_tro, vt.ten_vai_tro, COUNT(tk.id_tai_khoan) AS so_luong
       FROM TB_VAI_TRO vt
       LEFT JOIN TB_TAI_KHOAN tk ON tk.id_vai_tro = vt.id_vai_tro
       GROUP BY vt.id_vai_tro, vt.ma_vai_tro, vt.ten_vai_tro
       ORDER BY FIELD(vt.ma_vai_tro, 'STUDENT', 'MODERATOR', 'ADMIN')`
    );
    const [byClass] = await db.query(
      `SELECT COALESCE(NULLIF(hs.lop_sinh_hoat, ''), 'Khác') AS lop_sinh_hoat,
              COUNT(*) AS so_luong
       FROM TB_TAI_KHOAN tk
       LEFT JOIN TB_HO_SO_SINH_VIEN hs ON tk.id_tai_khoan = hs.id_tai_khoan
       GROUP BY COALESCE(NULLIF(hs.lop_sinh_hoat, ''), 'Khác')
       ORDER BY so_luong DESC, lop_sinh_hoat ASC`
    );
    const [topContributors] = await db.query(
      `SELECT COALESCE(hs.ho_ten, 'Thành viên UED') AS ho_ten,
              COALESCE(NULLIF(hs.lop_sinh_hoat, ''), 'Khác') AS lop_sinh_hoat,
              vt.ma_vai_tro,
              vt.ten_vai_tro,
              COUNT(tl.id_tai_lieu) AS so_tai_lieu,
              COALESCE(SUM(tl.luot_tai), 0) AS tong_luot_tai,
              COALESCE(SUM(tl.luot_xem), 0) AS tong_luot_xem
       FROM TB_TAI_KHOAN tk
       JOIN TB_VAI_TRO vt ON tk.id_vai_tro = vt.id_vai_tro
       LEFT JOIN TB_HO_SO_SINH_VIEN hs ON tk.id_tai_khoan = hs.id_tai_khoan
       LEFT JOIN TB_TAI_LIEU tl ON tl.id_nguoi_dang = tk.id_tai_khoan AND tl.trang_thai_duyet = 'APPROVED'
       GROUP BY tk.id_tai_khoan, hs.ho_ten, hs.lop_sinh_hoat, vt.ma_vai_tro, vt.ten_vai_tro
       ORDER BY so_tai_lieu DESC, tong_luot_tai DESC, tk.id_tai_khoan ASC`
    );
    return {
      byRole,
      byClass,
      topContributors: topContributors.slice(0, 10),
      allMembers: topContributors
    };
  }

  return null;
}

async function getModerationHistory(limit = 50) {
  const safeLimit = Math.max(1, Math.min(Number(limit) || 50, 200));
  const [rows] = await db.query(
    `SELECT ls.*,
            tl.tieu_de, tl.dinh_dang_tep, hp.ma_hoc_phan,
            COALESCE(hs.ho_ten, tk.email) AS ten_nguoi_duyet,
            vt.ma_vai_tro AS vai_tro_nguoi_duyet
     FROM TB_LICH_SU_KIEM_DUYET ls
     JOIN TB_TAI_LIEU tl ON ls.id_tai_lieu = tl.id_tai_lieu
     JOIN TB_HOC_PHAN hp ON tl.id_hoc_phan = hp.id_hoc_phan
     JOIN TB_TAI_KHOAN tk ON ls.id_nguoi_duyet = tk.id_tai_khoan
     JOIN TB_VAI_TRO vt ON tk.id_vai_tro = vt.id_vai_tro
     LEFT JOIN TB_HO_SO_SINH_VIEN hs ON tk.id_tai_khoan = hs.id_tai_khoan
     ORDER BY ls.thoi_gian_duyet DESC, ls.id_kiem_duyet DESC
     LIMIT ?`,
    [safeLimit]
  );
  return rows;
}

async function getModerationStatsForUser(id_nguoi_duyet) {
  const [[mine]] = await db.query(
    `SELECT COUNT(*) AS totalActions,
            SUM(hanh_dong = 'APPROVED') AS approvedByMe,
            SUM(hanh_dong = 'REJECTED') AS rejectedByMe,
            SUM(hanh_dong = 'HIDDEN') AS hiddenByMe
     FROM TB_LICH_SU_KIEM_DUYET
     WHERE id_nguoi_duyet = ?`,
    [id_nguoi_duyet]
  );
  return {
    totalActions: Number(mine.totalActions) || 0,
    approvedByMe: Number(mine.approvedByMe) || 0,
    rejectedByMe: Number(mine.rejectedByMe) || 0,
    hiddenByMe: Number(mine.hiddenByMe) || 0
  };
}

async function getAllCommentsForModeration(limit = 80) {
  const safeLimit = Math.max(1, Math.min(Number(limit) || 80, 200));
  const [rows] = await db.query(
    `SELECT bl.id_binh_luan, bl.id_tai_lieu, bl.noi_dung, bl.trang_thai, bl.ngay_tao,
            tl.tieu_de, hp.ma_hoc_phan,
            COALESCE(hs.ho_ten, tk.email) AS ho_ten,
            hs.lop_sinh_hoat, vt.ma_vai_tro
     FROM TB_BINH_LUAN bl
     JOIN TB_TAI_LIEU tl ON bl.id_tai_lieu = tl.id_tai_lieu
     JOIN TB_HOC_PHAN hp ON tl.id_hoc_phan = hp.id_hoc_phan
     JOIN TB_TAI_KHOAN tk ON bl.id_tai_khoan = tk.id_tai_khoan
     JOIN TB_VAI_TRO vt ON tk.id_vai_tro = vt.id_vai_tro
     LEFT JOIN TB_HO_SO_SINH_VIEN hs ON tk.id_tai_khoan = hs.id_tai_khoan
     ORDER BY bl.ngay_tao DESC, bl.id_binh_luan DESC
     LIMIT ?`,
    [safeLimit]
  );
  return rows;
}

async function updateCommentStatus(id_binh_luan, trang_thai) {
  await db.query(
    `UPDATE TB_BINH_LUAN SET trang_thai = ? WHERE id_binh_luan = ?`,
    [Number(trang_thai) ? 1 : 0, id_binh_luan]
  );
}

module.exports = {
  canViewDocument,
  searchDocuments,
  getDocumentById,
  getTagsForDocument,
  incrementViews,
  recordDownload,
  createDocument,
  getComments,
  addComment,
  getRatings,
  getUserRating,
  rateDocument,
  isBookmarked,
  toggleBookmark,
  updateBookmarkNote,
  getUserBookshelf,
  getAllDocumentsForAdmin,
  moderateDocument,
  deleteDocumentById,
  getSystemStats,
  getPublicStatsDetail,
  getModerationHistory,
  getModerationStatsForUser,
  getAllCommentsForModeration,
  updateCommentStatus
};
