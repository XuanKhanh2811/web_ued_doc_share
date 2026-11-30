const path = require('path');
const fs = require('fs');
const courseModel = require('../models/courseModel');
const documentModel = require('../models/documentModel');

exports.index = async (req, res) => {
  try {
    const { q = '', hoc_phan = '', loai = '' } = req.query;
    const [courses, docTypes, documents, stats] = await Promise.all([
      courseModel.getAllCourses(),
      courseModel.getAllDocTypes(),
      documentModel.searchDocuments({
        q,
        id_hoc_phan: hoc_phan,
        id_loai: loai,
        currentUser: req.session.user
      }),
      documentModel.getSystemStats()
    ]);

    res.render('documents/index', {
      title: 'Kho Học Liệu CNTT - UED DocShare',
      courses,
      docTypes,
      documents,
      stats,
      filters: { q, hoc_phan, loai }
    });
  } catch (err) {
    console.error(err);
    res.status(500).send('Lỗi truy vấn dữ liệu trang chủ: ' + err.message);
  }
};

exports.showUploadForm = async (req, res) => {
  try {
    const [courses, docTypes] = await Promise.all([
      courseModel.getAllCourses(),
      courseModel.getAllDocTypes()
    ]);
    res.render('documents/upload', {
      title: 'Đóng góp Tài liệu Học phần - UED DocShare',
      courses,
      docTypes
    });
  } catch (err) {
    console.error(err);
    req.session.flashError = 'Không thể tải biểu mẫu upload.';
    res.redirect('/');
  }
};

exports.uploadDocument = async (req, res) => {
  try {
    if (!req.file) {
      req.session.flashError = 'Vui lòng chọn tệp tài liệu hợp lệ (tối đa 25MB).';
      return res.redirect('/documents/upload');
    }

    const { tieu_de, id_hoc_phan, id_loai, mo_ta } = req.body;
    if (!tieu_de || !id_hoc_phan || !id_loai) {
      req.session.flashError = 'Vui lòng nhập tiêu đề, chọn học phần và loại tài liệu.';
      return res.redirect('/documents/upload');
    }

    const ext = path.extname(req.file.originalname).replace('.', '').toUpperCase() || 'FILE';
    const relativePath = '/uploads/' + req.file.filename;
    const role = req.session.user.ma_vai_tro;
    const isStaff = role === 'ADMIN' || role === 'MODERATOR';

    const created = await documentModel.createDocument({
      id_hoc_phan,
      id_loai,
      id_nguoi_dang: req.session.user.id_tai_khoan,
      isStaff,
      tieu_de,
      mo_ta,
      duong_dan_tep: relativePath,
      dinh_dang_tep: ext.slice(0, 15),
      dung_luong_byte: req.file.size
    });

    req.session.flashSuccess =
      created.trang_thai_duyet === 'APPROVED'
        ? 'Tải lên và xuất bản tài liệu thành công!'
        : 'Tải lên thành công! Tài liệu của bạn đang chờ Kiểm duyệt viên/Admin duyệt công khai.';
    res.redirect('/');
  } catch (err) {
    console.error(err);
    req.session.flashError = 'Lỗi khi lưu tài liệu: ' + err.message;
    res.redirect('/documents/upload');
  }
};

exports.detail = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const doc = await documentModel.getDocumentById(id);
    if (!doc) {
      req.session.flashError = 'Không tìm thấy tài liệu yêu cầu.';
      return res.redirect('/');
    }

    await documentModel.incrementViews(id);
    doc.luot_xem += 1;

    const userId = req.session.user ? req.session.user.id_tai_khoan : null;
    const [comments, bookmarked] = await Promise.all([
      documentModel.getComments(id),
      documentModel.isBookmarked(userId, id)
    ]);

    res.render('documents/detail', {
      title: `${doc.tieu_de} - UED DocShare`,
      doc,
      comments,
      bookmarked
    });
  } catch (err) {
    console.error(err);
    req.session.flashError = 'Không thể mở chi tiết tài liệu.';
    res.redirect('/');
  }
};

exports.download = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const doc = await documentModel.getDocumentById(id);
    if (!doc) {
      req.session.flashError = 'Tài liệu không tồn tại.';
      return res.redirect('/');
    }

    const userId = req.session.user ? req.session.user.id_tai_khoan : null;
    await documentModel.recordDownload(id, userId, req.ip);

    const filePath = path.join(__dirname, '..', 'public', doc.duong_dan_tep.replace(/^\//, ''));
    if (fs.existsSync(filePath)) {
      const downloadName = `${doc.ma_hoc_phan}_${doc.tieu_de.replace(/[^a-zA-Z0-9\u00C0-\u1EF9_-]+/g, '_')}.${doc.dinh_dang_tep.toLowerCase()}`;
      return res.download(filePath, downloadName);
    }

    req.session.flashError = 'Tệp vật lý không tồn tại trên máy chủ.';
    res.redirect(`/documents/${id}`);
  } catch (err) {
    console.error(err);
    req.session.flashError = 'Lỗi tải xuống tài liệu.';
    res.redirect('/');
  }
};

exports.postComment = async (req, res) => {
  const id = Number(req.params.id);
  const { noi_dung } = req.body;
  try {
    if (!noi_dung || !noi_dung.trim()) {
      req.session.flashError = 'Nội dung bình luận không được để trống.';
      return res.redirect(`/documents/${id}`);
    }
    await documentModel.addComment({
      id_tai_lieu: id,
      id_tai_khoan: req.session.user.id_tai_khoan,
      noi_dung
    });
    req.session.flashSuccess = 'Đã gửi bình luận của bạn.';
    res.redirect(`/documents/${id}`);
  } catch (err) {
    console.error(err);
    req.session.flashError = 'Không thể gửi bình luận.';
    res.redirect(`/documents/${id}`);
  }
};

exports.postRating = async (req, res) => {
  const id = Number(req.params.id);
  const { so_sao, nhan_xet } = req.body;
  try {
    await documentModel.rateDocument({
      id_tai_lieu: id,
      id_tai_khoan: req.session.user.id_tai_khoan,
      so_sao: Number(so_sao) || 5,
      nhan_xet
    });
    req.session.flashSuccess = 'Cảm ơn bạn đã đánh giá chất lượng tài liệu!';
    res.redirect(`/documents/${id}`);
  } catch (err) {
    console.error(err);
    req.session.flashError = 'Không thể lưu đánh giá.';
    res.redirect(`/documents/${id}`);
  }
};

exports.toggleBookmark = async (req, res) => {
  const id = Number(req.params.id);
  const { ghi_chu_on_tap } = req.body;
  try {
    const added = await documentModel.toggleBookmark(
      req.session.user.id_tai_khoan,
      id,
      ghi_chu_on_tap
    );
    req.session.flashSuccess = added
      ? 'Đã lưu tài liệu vào Tủ sách cá nhân!'
      : 'Đã gỡ tài liệu khỏi Tủ sách cá nhân.';
    res.redirect(req.get('Referrer') || `/documents/${id}`);
  } catch (err) {
    console.error(err);
    req.session.flashError = 'Lỗi cập nhật tủ sách cá nhân.';
    res.redirect(`/documents/${id}`);
  }
};

exports.bookshelf = async (req, res) => {
  try {
    const items = await documentModel.getUserBookshelf(req.session.user.id_tai_khoan);
    res.render('documents/bookshelf', {
      title: 'Tủ Sách Cá Nhân - UED DocShare',
      items
    });
  } catch (err) {
    console.error(err);
    req.session.flashError = 'Không thể tải tủ sách cá nhân.';
    res.redirect('/');
  }
};
