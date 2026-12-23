const path = require('path');
const fs = require('fs');
const courseModel = require('../models/courseModel');
const documentModel = require('../models/documentModel');
const { parsePositiveInt } = require('../utils/validators');
const { resolveDocumentFilePath } = require('../utils/storagePaths');
const { extractPptxOutline, sanitizePptxBuffer } = require('../utils/pptxExtractor');
const {
  convertLegacyOfficeToPdf,
  extractDocxHtml,
  extractDocContent,
  extractPptOutline
} = require('../utils/officeExtractor');

const PREVIEW_MIME_TYPES = {
  PDF: 'application/pdf',
  PPTX: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  PPT: 'application/vnd.ms-powerpoint',
  DOCX: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  DOC: 'application/msword',
  XLSX: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  XLS: 'application/vnd.ms-excel',
  TXT: 'text/plain; charset=utf-8'
};

function cleanupUploadedFile(file) {
  if (file && file.path) {
    fs.promises.unlink(file.path).catch(() => {});
  }
}

async function loadAccessibleDocument(req, res, { json = true } = {}) {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    if (json) {
      res.status(400).json({ ok: false, message: 'ID tài liệu không hợp lệ.' });
    } else {
      res.status(404).send('ID tài liệu không hợp lệ.');
    }
    return null;
  }

  const doc = await documentModel.getDocumentById(id);
  if (!doc) {
    if (json) {
      res.status(404).json({ ok: false, message: 'Không tìm thấy tài liệu.' });
    } else {
      res.status(404).send('Không tìm thấy tài liệu.');
    }
    return null;
  }

  if (!documentModel.canViewDocument(doc, req.session.user)) {
    const msg = json ? 'Bạn không có quyền truy cập tài liệu này.' : 'Bạn không có quyền xem tài liệu này.';
    if (json) {
      res.status(403).json({ ok: false, message: msg });
    } else {
      res.status(403).send(msg);
    }
    return null;
  }

  return doc;
}

exports.index = async (req, res) => {
  try {
    const {
      q = '',
      hoc_phan = '',
      loai = '',
      dinh_dang = '',
      sort = 'newest',
      page = '1'
    } = req.query;

    const [courses, docTypes, searchResult, stats] = await Promise.all([
      courseModel.getAllCourses(),
      courseModel.getAllDocTypes(),
      documentModel.searchDocuments({
        q,
        id_hoc_phan: hoc_phan,
        id_loai: loai,
        dinh_dang,
        sort,
        page: Number(page) || 1,
        limit: 12,
        currentUser: req.session.user
      }),
      documentModel.getSystemStats()
    ]);

    res.render('documents/index', {
      title: 'Kho Học Liệu CNTT - UED DocShare',
      courses,
      docTypes,
      documents: searchResult.rows,
      pagination: {
        page: searchResult.page,
        totalPages: searchResult.totalPages,
        totalItems: searchResult.totalItems
      },
      stats,
      filters: { q, hoc_phan, loai, dinh_dang, sort }
    });
  } catch (err) {
    console.error(err);
    res.status(500).send('Lỗi truy vấn dữ liệu trang chủ: ' + err.message);
  }
};

exports.statsDetailApi = async (req, res) => {
  try {
    const type = String(req.params.type || '').toLowerCase();
    if (!['documents', 'courses', 'downloads', 'members'].includes(type)) {
      return res.status(400).json({ ok: false, message: 'Loại thống kê không hợp lệ.' });
    }
    const data = await documentModel.getPublicStatsDetail(type);
    return res.json({ ok: true, type, data });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ ok: false, message: 'Không thể tải số liệu thống kê chi tiết.' });
  }
};

exports.showUploadForm = async (req, res) => {
  try {
    const [courses, docTypes, semesters] = await Promise.all([
      courseModel.getAllCourses(),
      courseModel.getAllDocTypes(),
      courseModel.getAllSemesters()
    ]);
    res.render('documents/upload', {
      title: 'Đóng góp Tài liệu Học phần - UED DocShare',
      courses,
      docTypes,
      semesters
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

    const {
      tieu_de,
      id_hoc_phan,
      ma_hoc_phan_moi,
      ten_hoc_phan_moi,
      id_hoc_ky_moi,
      so_tin_chi_moi,
      id_loai,
      mo_ta,
      tu_khoa
    } = req.body;

    if (!tieu_de || !tieu_de.trim() || !id_hoc_phan || !id_loai) {
      cleanupUploadedFile(req.file);
      req.session.flashError = 'Vui lòng nhập tiêu đề, chọn học phần và loại tài liệu.';
      return res.redirect('/documents/upload');
    }

    let resolvedCourseId = id_hoc_phan;
    if (id_hoc_phan === '__OTHER__') {
      if (!ten_hoc_phan_moi || !ten_hoc_phan_moi.trim()) {
        cleanupUploadedFile(req.file);
        req.session.flashError = 'Vui lòng nhập tên học phần mới khi chọn "Học phần khác".';
        return res.redirect('/documents/upload');
      }
      resolvedCourseId = await courseModel.findOrCreateCourse({
        ma_hoc_phan: ma_hoc_phan_moi,
        ten_hoc_phan: ten_hoc_phan_moi,
        id_hoc_ky: id_hoc_ky_moi,
        so_tin_chi: so_tin_chi_moi
      });
    }

    const ext = path.extname(req.file.originalname).replace('.', '').toUpperCase() || 'FILE';
    const relativePath = '/uploads/' + req.file.filename;
    const role = req.session.user.ma_vai_tro;
    const isStaff = role === 'ADMIN' || role === 'MODERATOR';

    const created = await documentModel.createDocument({
      id_hoc_phan: resolvedCourseId,
      id_loai,
      id_nguoi_dang: req.session.user.id_tai_khoan,
      isStaff,
      tieu_de,
      mo_ta,
      tu_khoa,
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
    cleanupUploadedFile(req.file);
    console.error(err);
    req.session.flashError = 'Lỗi khi lưu tài liệu: ' + err.message;
    res.redirect('/documents/upload');
  }
};

exports.detail = async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      if (/\.[a-z0-9]{1,8}$/i.test(req.params.id || '') || !req.accepts('html')) {
        return res.status(404).end();
      }
      req.session.flashError = 'Đường dẫn tài liệu không hợp lệ.';
      return res.redirect('/');
    }

    const doc = await documentModel.getDocumentById(id);
    if (!doc) {
      req.session.flashError = 'Không tìm thấy tài liệu yêu cầu.';
      return res.redirect('/');
    }

    if (!documentModel.canViewDocument(doc, req.session.user)) {
      req.session.flashError = 'Tài liệu này đang chờ kiểm duyệt hoặc không khả dụng công khai.';
      return res.redirect('/');
    }

    await documentModel.incrementViews(id);
    doc.luot_xem += 1;

    const userId = req.session.user ? req.session.user.id_tai_khoan : null;
    const [comments, ratings, userRating, bookmarked, tags] = await Promise.all([
      documentModel.getComments(id),
      documentModel.getRatings(id),
      documentModel.getUserRating(userId, id),
      documentModel.isBookmarked(userId, id),
      documentModel.getTagsForDocument(id)
    ]);

    const filePath = resolveDocumentFilePath(doc);
    const fileExists = Boolean(filePath && fs.existsSync(filePath));
    let txtPreview = null;
    if (fileExists && doc.dinh_dang_tep === 'TXT') {
      try {
        const raw = await fs.promises.readFile(filePath, 'utf8');
        txtPreview = raw.length > 65536 ? `${raw.slice(0, 65536)}\n\n... (Đã rút gọn để hiển thị xem trước)` : raw;
      } catch (e) {
        txtPreview = null;
      }
    }

    res.render('documents/detail', {
      title: `${doc.tieu_de} - UED DocShare`,
      doc,
      comments,
      ratings,
      userRating,
      bookmarked,
      tags,
      fileExists,
      txtPreview
    });
  } catch (err) {
    console.error(err);
    req.session.flashError = 'Không thể mở chi tiết tài liệu.';
    res.redirect('/');
  }
};

exports.previewFile = async (req, res) => {
  try {
    const doc = await loadAccessibleDocument(req, res, { json: false });
    if (!doc) return;

    const filePath = resolveDocumentFilePath(doc);
    if (!filePath || !fs.existsSync(filePath)) {
      return res.status(404).send('Tệp vật lý không tồn tại trên máy chủ.');
    }

    const ext = (doc.dinh_dang_tep || '').toUpperCase();
    const mimeType = PREVIEW_MIME_TYPES[ext] || 'application/octet-stream';
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (ext === 'PPTX' && req.query.viewer === '1') {
      const rawBuf = await fs.promises.readFile(filePath);
      const cleanBuf = await sanitizePptxBuffer(rawBuf);
      return res.send(cleanBuf);
    }

    return res.sendFile(filePath);
  } catch (err) {
    console.error(err);
    res.status(500).send('Không thể phát tệp xem trước.');
  }
};

exports.pptxOutline = async (req, res) => {
  try {
    const doc = await loadAccessibleDocument(req, res, { json: true });
    if (!doc) return;
    if ((doc.dinh_dang_tep || '').toUpperCase() !== 'PPTX') {
      return res.status(400).json({ ok: false, message: 'Tài liệu không phải định dạng PPTX.' });
    }

    const filePath = resolveDocumentFilePath(doc);
    if (!filePath || !fs.existsSync(filePath)) {
      return res.status(404).json({ ok: false, message: 'Tệp PPTX không tồn tại trên máy chủ.' });
    }

    const outline = await extractPptxOutline(filePath);
    res.json({ ok: true, ...outline });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, message: 'Không thể trích xuất nội dung slide từ tệp PPTX.' });
  }
};

exports.pptOutline = async (req, res) => {
  try {
    const doc = await loadAccessibleDocument(req, res, { json: true });
    if (!doc) return;
    if ((doc.dinh_dang_tep || '').toUpperCase() !== 'PPT') {
      return res.status(400).json({ ok: false, message: 'Tài liệu không phải định dạng PPT.' });
    }

    const filePath = resolveDocumentFilePath(doc);
    if (!filePath || !fs.existsSync(filePath)) {
      return res.status(404).json({ ok: false, message: 'Tệp PPT không tồn tại trên máy chủ.' });
    }

    const outline = await extractPptOutline(filePath);
    res.json({ ok: true, ...outline });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, message: 'Không thể trích xuất nội dung slide từ tệp PPT.' });
  }
};

exports.wordContent = async (req, res) => {
  try {
    const doc = await loadAccessibleDocument(req, res, { json: true });
    if (!doc) return;

    const ext = (doc.dinh_dang_tep || '').toUpperCase();
    if (ext !== 'DOC' && ext !== 'DOCX') {
      return res.status(400).json({ ok: false, message: 'Tài liệu không phải định dạng Word (DOC/DOCX).' });
    }

    const filePath = resolveDocumentFilePath(doc);
    if (!filePath || !fs.existsSync(filePath)) {
      return res.status(404).json({ ok: false, message: 'Tệp Word không tồn tại trên máy chủ.' });
    }

    if (ext === 'DOCX') {
      const data = await extractDocxHtml(filePath);
      return res.json({ ok: true, format: 'DOCX', html: data.html });
    }

    const data = await extractDocContent(filePath);
    return res.json({ ok: true, format: 'DOC', ...data });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, message: 'Không thể trích xuất nội dung tệp Word: ' + err.message });
  }
};

exports.officePdf = async (req, res) => {
  try {
    const doc = await loadAccessibleDocument(req, res, { json: true });
    if (!doc) return;

    const ext = (doc.dinh_dang_tep || '').toUpperCase();
    if (ext !== 'DOC' && ext !== 'PPT') {
      return res.status(400).json({ ok: false, message: 'Chỉ hỗ trợ chuyển đổi xem trước PDF cho DOC/PPT.' });
    }

    const filePath = resolveDocumentFilePath(doc);
    if (!filePath || !fs.existsSync(filePath)) {
      return res.status(404).json({ ok: false, message: 'Tệp vật lý không tồn tại trên máy chủ.' });
    }

    const pdfPath = await convertLegacyOfficeToPdf(filePath, ext, doc.id_tai_lieu);
    if (!pdfPath) {
      return res.status(404).json({
        ok: false,
        message: 'Máy chủ chưa cài Microsoft Office / LibreOffice để chuyển PDF trực quan; hệ thống dùng trình đọc văn bản thay thế.'
      });
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.sendFile(pdfPath);
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, message: 'Lỗi chuyển đổi bản xem trước PDF.' });
  }
};

exports.download = async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      req.session.flashError = 'ID tài liệu không hợp lệ.';
      return res.redirect('/');
    }
    const doc = await documentModel.getDocumentById(id);
    if (!doc) {
      req.session.flashError = 'Tài liệu không tồn tại.';
      return res.redirect('/');
    }

    if (!documentModel.canViewDocument(doc, req.session.user)) {
      req.session.flashError = 'Tài liệu này đang chờ kiểm duyệt hoặc không khả dụng công khai.';
      return res.redirect('/');
    }

    const filePath = resolveDocumentFilePath(doc);
    if (filePath && fs.existsSync(filePath)) {
      const userId = req.session.user ? req.session.user.id_tai_khoan : null;
      await documentModel.recordDownload(id, userId, req.ip);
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
  const id = parsePositiveInt(req.params.id);
  const { noi_dung } = req.body;
  try {
    if (!id) {
      req.session.flashError = 'ID tài liệu không hợp lệ.';
      return res.redirect('/');
    }
    const doc = await documentModel.getDocumentById(id);
    if (!doc || !documentModel.canViewDocument(doc, req.session.user)) {
      req.session.flashError = 'Không thể bình luận trên tài liệu này.';
      return res.redirect('/');
    }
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
    res.redirect(id ? `/documents/${id}` : '/');
  }
};

exports.postRating = async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  const { so_sao, nhan_xet } = req.body;
  try {
    if (!id) {
      req.session.flashError = 'ID tài liệu không hợp lệ.';
      return res.redirect('/');
    }
    const doc = await documentModel.getDocumentById(id);
    if (!doc || !documentModel.canViewDocument(doc, req.session.user)) {
      req.session.flashError = 'Không thể đánh giá tài liệu này.';
      return res.redirect('/');
    }
    const stars = Math.min(5, Math.max(1, parseInt(so_sao, 10) || 5));
    await documentModel.rateDocument({
      id_tai_lieu: id,
      id_tai_khoan: req.session.user.id_tai_khoan,
      so_sao: stars,
      nhan_xet
    });
    req.session.flashSuccess = 'Cảm ơn bạn đã đánh giá chất lượng tài liệu!';
    res.redirect(`/documents/${id}`);
  } catch (err) {
    console.error(err);
    req.session.flashError = 'Không thể lưu đánh giá.';
    res.redirect(id ? `/documents/${id}` : '/');
  }
};

exports.toggleBookmark = async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  const { ghi_chu_on_tap } = req.body;
  try {
    if (!id) {
      req.session.flashError = 'ID tài liệu không hợp lệ.';
      return res.redirect('/');
    }
    const doc = await documentModel.getDocumentById(id);
    if (!doc || !documentModel.canViewDocument(doc, req.session.user)) {
      req.session.flashError = 'Không thể lưu tài liệu này.';
      return res.redirect('/');
    }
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
    res.redirect(id ? `/documents/${id}` : '/');
  }
};

exports.updateBookmarkNote = async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  const { ghi_chu_on_tap } = req.body;
  try {
    if (!id) {
      req.session.flashError = 'ID tài liệu không hợp lệ.';
      return res.redirect('/bookshelf');
    }
    await documentModel.updateBookmarkNote(req.session.user.id_tai_khoan, id, ghi_chu_on_tap);
    req.session.flashSuccess = 'Đã cập nhật ghi chú ôn tập.';
    res.redirect('/bookshelf');
  } catch (err) {
    console.error(err);
    req.session.flashError = 'Không thể cập nhật ghi chú.';
    res.redirect('/bookshelf');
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
