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

module.exports = {
  getAllCourses,
  getAllCoursesForAdmin,
  getAllDocTypes,
  getAllSemesters,
  createCourse,
  updateCourse,
  toggleCourseStatus
};
