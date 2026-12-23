const documentModel = require('../models/documentModel');
const { parsePositiveInt } = require('../utils/validators');

exports.dashboard = async (req, res) => {
  try {
    const rawStatus = (req.query.status || '').toUpperCase();
    const statusFilter = ['ALL', 'PENDING', 'APPROVED', 'REJECTED', 'HIDDEN'].includes(rawStatus)
      ? rawStatus
      : 'PENDING';
    const queryStatus = statusFilter === 'ALL' ? '' : statusFilter;

    const [documents, stats, myModStats, history, comments] = await Promise.all([
      documentModel.getAllDocumentsForAdmin(queryStatus),
      documentModel.getSystemStats(),
      documentModel.getModerationStatsForUser(req.session.user.id_tai_khoan),
      documentModel.getModerationHistory(60),
      documentModel.getAllCommentsForModeration(80)
    ]);

    res.render('moderator/dashboard', {
      title: 'Khu vực Kiểm duyệt Học liệu - UED DocShare',
      documents,
      stats,
      myModStats,
      history,
      comments,
      statusFilter
    });
  } catch (err) {
    console.error(err);
    req.session.flashError = 'Lỗi tải khu vực kiểm duyệt: ' + err.message;
    res.redirect('/');
  }
};

exports.moderateDocument = async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  const { hanh_dong, ghi_chu_ly_do, redirect_status } = req.body;
  const backUrl = redirect_status ? `/moderator?status=${encodeURIComponent(redirect_status)}` : '/moderator';
  try {
    if (!id) {
      req.session.flashError = 'ID tài liệu không hợp lệ.';
      return res.redirect(backUrl);
    }
    if (!['APPROVED', 'REJECTED', 'HIDDEN'].includes(hanh_dong)) {
      req.session.flashError = 'Hành động kiểm duyệt không hợp lệ.';
      return res.redirect(backUrl);
    }

    await documentModel.moderateDocument({
      id_tai_lieu: id,
      id_nguoi_duyet: req.session.user.id_tai_khoan,
      hanh_dong,
      ghi_chu_ly_do
    });

    const msgMap = {
      APPROVED: 'Đã duyệt xuất bản tài liệu thành công!',
      REJECTED: 'Đã từ chối tài liệu và ghi nhận lý do.',
      HIDDEN: 'Đã tạm ẩn tài liệu khỏi danh sách công khai.'
    };
    req.session.flashSuccess = msgMap[hanh_dong];
    res.redirect(backUrl);
  } catch (err) {
    console.error(err);
    req.session.flashError = 'Lỗi khi kiểm duyệt tài liệu: ' + err.message;
    res.redirect(backUrl);
  }
};

exports.toggleCommentStatus = async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  const { trang_thai } = req.body;
  try {
    if (!id) {
      req.session.flashError = 'ID bình luận không hợp lệ.';
      return res.redirect('/moderator#comments');
    }
    const nextStatus = Number(trang_thai) ? 1 : 0;
    await documentModel.updateCommentStatus(id, nextStatus);
    req.session.flashSuccess = nextStatus
      ? 'Đã khôi phục hiển thị bình luận.'
      : 'Đã ẩn bình luận vi phạm khỏi trang tài liệu.';
    res.redirect('/moderator#comments');
  } catch (err) {
    console.error(err);
    req.session.flashError = 'Không thể cập nhật trạng thái bình luận: ' + err.message;
    res.redirect('/moderator#comments');
  }
};
