const fs = require('fs');
const courseModel = require('../models/courseModel');
const documentModel = require('../models/documentModel');
const userModel = require('../models/userModel');
const { parsePositiveInt } = require('../utils/validators');
const { resolveDocumentFilePath } = require('../utils/storagePaths');

exports.dashboard = async (req, res) => {
  try {
    const statusFilter = (req.query.status || '').toUpperCase();
    const [documents, courses, semesters, stats, users] = await Promise.all([
      documentModel.getAllDocumentsForAdmin(statusFilter),
      courseModel.getAllCourses(),
      courseModel.getAllSemesters(),
      documentModel.getSystemStats(),
      userModel.getAllUsersForAdmin()
    ]);

    res.render('admin/dashboard', {
      title: 'Quản trị & Kiểm duyệt Học liệu - UED DocShare',
      documents,
      courses,
      semesters,
      stats,
      users,
      statusFilter
    });
  } catch (err) {
    console.error(err);
    req.session.flashError = 'Lỗi tải trang quản trị: ' + err.message;
    res.redirect('/');
  }
};

exports.moderate = async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  const { hanh_dong, ghi_chu_ly_do } = req.body;
  try {
    if (!id) {
      req.session.flashError = 'ID tài liệu không hợp lệ.';
      return res.redirect('/admin');
    }
    if (!['APPROVED', 'REJECTED', 'HIDDEN'].includes(hanh_dong)) {
      req.session.flashError = 'Hành động kiểm duyệt không hợp lệ.';
      return res.redirect('/admin');
    }

    await documentModel.moderateDocument({
      id_tai_lieu: id,
      id_nguoi_duyet: req.session.user.id_tai_khoan,
      hanh_dong,
      ghi_chu_ly_do
    });

    const msgMap = {
      APPROVED: 'Đã duyệt xuất bản tài liệu thành công!',
      REJECTED: 'Đã từ chối tài liệu.',
      HIDDEN: 'Đã ẩn tài liệu khỏi danh sách công khai.'
    };
    req.session.flashSuccess = msgMap[hanh_dong];
    res.redirect('/admin');
  } catch (err) {
    console.error(err);
    req.session.flashError = 'Lỗi khi kiểm duyệt tài liệu: ' + err.message;
    res.redirect('/admin');
  }
};

exports.deleteDocument = async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  try {
    if (!id) {
      req.session.flashError = 'ID tài liệu không hợp lệ.';
      return res.redirect('/admin');
    }
    const doc = await documentModel.getDocumentById(id);
    if (doc) {
      await documentModel.deleteDocumentById(id);
      const filePath = resolveDocumentFilePath(doc);
      if (filePath && fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }
    req.session.flashSuccess = 'Đã xóa vĩnh viễn tài liệu khỏi hệ thống.';
    res.redirect('/admin');
  } catch (err) {
    console.error(err);
    req.session.flashError = 'Không thể xóa tài liệu: ' + err.message;
    res.redirect('/admin');
  }
};

exports.createCourse = async (req, res) => {
  const { id_hoc_ky, ma_hoc_phan, ten_hoc_phan, so_tin_chi, mo_ta } = req.body;
  try {
    if (!ma_hoc_phan || !ten_hoc_phan) {
      req.session.flashError = 'Vui lòng nhập Mã học phần và Tên học phần.';
      return res.redirect('/admin');
    }
    await courseModel.createCourse({ id_hoc_ky, ma_hoc_phan, ten_hoc_phan, so_tin_chi, mo_ta });
    req.session.flashSuccess = `Đã thêm học phần ${ma_hoc_phan.toUpperCase()} - ${ten_hoc_phan}!`;
    res.redirect('/admin');
  } catch (err) {
    console.error(err);
    req.session.flashError =
      err.code === 'ER_DUP_ENTRY'
        ? 'Mã học phần này đã tồn tại.'
        : 'Lỗi thêm học phần: ' + err.message;
    res.redirect('/admin');
  }
};

exports.toggleUserStatus = async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  const { trang_thai } = req.body;
  try {
    if (!id) {
      req.session.flashError = 'ID tài khoản không hợp lệ.';
      return res.redirect('/admin#users');
    }
    if (req.session.user.ma_vai_tro !== 'ADMIN') {
      req.session.flashError = 'Chỉ Quản trị viên (ADMIN) mới có quyền khóa/mở khóa tài khoản.';
      return res.redirect('/admin#users');
    }
    if (id === Number(req.session.user.id_tai_khoan)) {
      req.session.flashError = 'Không thể tự khóa tài khoản đang đăng nhập.';
      return res.redirect('/admin#users');
    }
    if (!['ACTIVE', 'LOCKED'].includes(trang_thai)) {
      req.session.flashError = 'Trạng thái tài khoản không hợp lệ.';
      return res.redirect('/admin#users');
    }
    await userModel.updateUserStatus(id, trang_thai);
    req.session.flashSuccess =
      trang_thai === 'LOCKED' ? 'Đã khóa tài khoản thành viên.' : 'Đã mở khóa tài khoản thành viên.';
    res.redirect('/admin#users');
  } catch (err) {
    console.error(err);
    req.session.flashError = 'Lỗi cập nhật trạng thái tài khoản: ' + err.message;
    res.redirect('/admin#users');
  }
};
