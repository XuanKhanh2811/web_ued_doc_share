const db = require('../config/db');

async function getAllCourses() {
  const [rows] = await db.query(
    `SELECT hp.*, hk.ten_hoc_ky, hk.nam_hoc,
            (SELECT COUNT(*) FROM TB_TAI_LIEU tl WHERE tl.id_hoc_phan = hp.id_hoc_phan AND tl.trang_thai_duyet = 'APPROVED') AS so_tai_lieu
     FROM TB_HOC_PHAN hp
     JOIN TB_HOC_KY hk ON hp.id_hoc_ky = hk.id_hoc_ky
     WHERE hp.trang_thai = 1
     ORDER BY hp.ma_hoc_phan ASC`
  );
  return rows;
}

async function getAllDocTypes() {
  const [rows] = await db.query(
    `SELECT * FROM TB_LOAI_TAI_LIEU WHERE trang_thai = 1 ORDER BY id_loai ASC`
  );
  return rows;
}

async function getAllSemesters() {
  const [rows] = await db.query(
    `SELECT * FROM TB_HOC_KY WHERE trang_thai = 1 ORDER BY id_hoc_ky ASC`
  );
  return rows;
}

async function getAllCoursesForAdmin() {
  const [rows] = await db.query(
    `SELECT hp.*, hk.ten_hoc_ky, hk.nam_hoc,
            (SELECT COUNT(*) FROM TB_TAI_LIEU tl WHERE tl.id_hoc_phan = hp.id_hoc_phan AND tl.trang_thai_duyet = 'APPROVED') AS so_tai_lieu,
            (SELECT COUNT(*) FROM TB_TAI_LIEU tl WHERE tl.id_hoc_phan = hp.id_hoc_phan) AS tong_tai_lieu
     FROM TB_HOC_PHAN hp
     JOIN TB_HOC_KY hk ON hp.id_hoc_ky = hk.id_hoc_ky
     ORDER BY hp.trang_thai DESC, hp.ma_hoc_phan ASC`
  );
  return rows;
}

async function createCourse({ id_hoc_ky, ma_hoc_phan, ten_hoc_phan, so_tin_chi, mo_ta }) {
  const [result] = await db.query(
    `INSERT INTO TB_HOC_PHAN (id_hoc_ky, ma_hoc_phan, ten_hoc_phan, so_tin_chi, mo_ta, trang_thai)
     VALUES (?, ?, ?, ?, ?, 1)`,
    [
      Number(id_hoc_ky) || 1,
      ma_hoc_phan.trim().toUpperCase(),
      ten_hoc_phan.trim(),
      Number(so_tin_chi) || 3,
      mo_ta || null
    ]
  );
  return result.insertId;
}

async function updateCourse(id_hoc_phan, { id_hoc_ky, ma_hoc_phan, ten_hoc_phan, so_tin_chi, mo_ta }) {
  await db.query(
    `UPDATE TB_HOC_PHAN
     SET id_hoc_ky = ?, ma_hoc_phan = ?, ten_hoc_phan = ?, so_tin_chi = ?, mo_ta = ?
     WHERE id_hoc_phan = ?`,
    [
      Number(id_hoc_ky) || 1,
      ma_hoc_phan.trim().toUpperCase(),
      ten_hoc_phan.trim(),
      Math.min(10, Math.max(1, Number(so_tin_chi) || 3)),
      mo_ta ? mo_ta.trim() : null,
      Number(id_hoc_phan)
    ]
  );
}

async function toggleCourseStatus(id_hoc_phan, trang_thai) {
  await db.query(
    `UPDATE TB_HOC_PHAN SET trang_thai = ? WHERE id_hoc_phan = ?`,
    [Number(trang_thai) ? 1 : 0, Number(id_hoc_phan)]
  );
}

function generateCourseCodeFromName(name) {
  const clean = String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .trim();
  const initials = clean
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 6);
  const suffix = String(Date.now()).slice(-4);
  return `${initials || 'HP'}${suffix}`.slice(0, 20);
}

async function findOrCreateCourse({ ma_hoc_phan, ten_hoc_phan, id_hoc_ky, so_tin_chi }) {
  const cleanName = String(ten_hoc_phan || '').trim().slice(0, 150);
  const cleanCode = String(ma_hoc_phan || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 20);
  if (!cleanName) {
    throw new Error('Vui lòng nhập tên học phần mới.');
  }

  if (cleanCode) {
    const [byCode] = await db.query(
      `SELECT id_hoc_phan FROM TB_HOC_PHAN WHERE ma_hoc_phan = ? LIMIT 1`,
      [cleanCode]
    );
    if (byCode.length > 0) {
      return byCode[0].id_hoc_phan;
    }
  }

  const [byName] = await db.query(
    `SELECT id_hoc_phan FROM TB_HOC_PHAN WHERE LOWER(ten_hoc_phan) = LOWER(?) LIMIT 1`,
    [cleanName]
  );
  if (byName.length > 0) {
    return byName[0].id_hoc_phan;
  }

  const finalCode = cleanCode || generateCourseCodeFromName(cleanName);
  const safeCredits = Math.min(10, Math.max(1, Number(so_tin_chi) || 3));
  let safeSemesterId = Number(id_hoc_ky) || 0;
  if (!safeSemesterId) {
    const [sems] = await db.query(`SELECT id_hoc_ky FROM TB_HOC_KY WHERE trang_thai = 1 ORDER BY id_hoc_ky ASC LIMIT 1`);
    safeSemesterId = sems.length > 0 ? sems[0].id_hoc_ky : 1;
  }

  const [result] = await db.query(
    `INSERT INTO TB_HOC_PHAN (id_hoc_ky, ma_hoc_phan, ten_hoc_phan, so_tin_chi, mo_ta, trang_thai)
     VALUES (?, ?, ?, ?, ?, 1)`,
    [safeSemesterId, finalCode, cleanName, safeCredits, 'Học phần do thành viên bổ sung khi tải tài liệu lên']
  );
  return result.insertId;
}

module.exports = {
  getAllCourses,
  getAllCoursesForAdmin,
  getAllDocTypes,
  getAllSemesters,
  createCourse,
  updateCourse,
  toggleCourseStatus,
  findOrCreateCourse
};
