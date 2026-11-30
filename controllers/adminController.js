const fs = require('fs');
const path = require('path');
const courseModel = require('../models/courseModel');
const documentModel = require('../models/documentModel');

exports.dashboard = async (req, res) => {
  try {
    const [documents, courses, semesters, stats] = await Promise.all([
      documentModel.getAllDocumentsForAdmin(),
      courseModel.getAllCourses(),
      courseModel.getAllSemesters(),
      documentModel.getSystemStats()
    ]);

    res.render('admin/dashboard', {
      title: 'Quản trị & Kiểm duyệt Học liệu - UED DocShare',
      documents,
      courses,
      semesters,
      stats
    });
  } catch (err) {
    console.error(err);
    req.session.flashError = 'Lỗi tải trang quản trị: ' + err.message;
    res.redirect('/');
  }
};

exports.moderate = async (req, res) => {
  const id = Number(req.params.id);
  const { hanh_dong, ghi_chu_ly_do } = req.body;
  try {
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
  const id = Number(req.params.id);
  try {
    const doc = await documentModel.getDocumentById(id);
    if (doc) {
      await documentModel.deleteDocumentById(id);
      const filePath = path.join(__dirname, '..', 'public', doc.duong_dan_tep.replace(/^\//, ''));
      if (fs.existsSync(filePath)) {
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
