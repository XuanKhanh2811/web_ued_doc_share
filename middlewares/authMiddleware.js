const userModel = require('../models/userModel');

async function attachUserToViews(req, res, next) {
  res.locals.currentUser = null;
  res.locals.flashSuccess = req.session ? (req.session.flashSuccess || null) : null;
  res.locals.flashError = req.session ? (req.session.flashError || null) : null;
  if (req.session) {
    delete req.session.flashSuccess;
    delete req.session.flashError;
  }

  if (req.session && req.session.user && req.session.user.id_tai_khoan) {
    try {
      const fresh = await userModel.findByIdForSession(req.session.user.id_tai_khoan);

      // Tài khoản đã bị xóa hoặc bị khóa -> đá khỏi phiên đăng nhập ngay lập tức
      if (!fresh || fresh.trang_thai === 'LOCKED') {
        const kickMsg = !fresh
          ? 'Tài khoản của bạn đã bị xóa khỏi hệ thống.'
          : 'Tài khoản của bạn đã bị khóa bởi Quản trị viên.';
        return req.session.destroy(() => {
          res.locals.currentUser = null;
          if (req.path.startsWith('/api/') || req.xhr || req.get('Accept')?.includes('application/json')) {
            return res.status(401).json({ ok: false, message: kickMsg });
          }
          if (req.path === '/login' || req.path === '/logout' || req.path === '/register') {
            res.locals.flashError = kickMsg;
            return next();
          }
          return res.redirect('/login');
        });
      }

      // Đồng bộ vai trò mới nhất từ DB (hạ xuống STUDENT hoặc nâng lên ADMIN/MODERATOR có hiệu lực ngay lập tức)
      req.session.user = {
        id_tai_khoan: fresh.id_tai_khoan,
        email: fresh.email,
        ma_vai_tro: fresh.ma_vai_tro,
        ten_vai_tro: fresh.ten_vai_tro,
        ho_ten: fresh.ho_ten || fresh.email,
        ma_sinh_vien: fresh.ma_sinh_vien || 'N/A',
        lop_sinh_hoat: fresh.lop_sinh_hoat || 'CNTT-UED'
      };
      res.locals.currentUser = req.session.user;
    } catch (err) {
      // Nếu lỗi DB tạm thời, giữ session hiện tại để không sập trang
      console.error('[AUTH SYNC]', err.message);
      res.locals.currentUser = req.session.user;
    }
  }

  next();
}

function requireAuth(req, res, next) {
  if (!req.session.user) {
    req.session.flashError = 'Vui lòng đăng nhập tài khoản sinh viên UED để thực hiện chức năng này.';
    return res.redirect('/login');
  }
  next();
}

function requireStaff(req, res, next) {
  if (!req.session.user) {
    req.session.flashError = 'Vui lòng đăng nhập để tiếp tục.';
    return res.redirect('/login');
  }
  const role = req.session.user.ma_vai_tro;
  if (role !== 'ADMIN' && role !== 'MODERATOR') {
    req.session.flashError = 'Bạn không có quyền truy cập khu vực kiểm duyệt nội dung.';
    return res.redirect('/');
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.session.user) {
    req.session.flashError = 'Vui lòng đăng nhập bằng tài khoản Quản trị viên (ADMIN).';
    return res.redirect('/login');
  }
  const role = req.session.user.ma_vai_tro;
  if (role === 'MODERATOR') {
    req.session.flashError = 'Khu vực Quản trị Hệ thống chỉ dành cho Quản trị viên (ADMIN). Bạn đã được chuyển về Khu vực Kiểm duyệt.';
    return res.redirect('/moderator');
  }
  if (role !== 'ADMIN') {
    req.session.flashError = 'Bạn không có quyền truy cập khu vực Quản trị Hệ thống.';
    return res.redirect('/');
  }
  next();
}

module.exports = {
  attachUserToViews,
  requireAuth,
  requireStaff,
  requireAdmin
};
