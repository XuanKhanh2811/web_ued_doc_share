function attachUserToViews(req, res, next) {
  res.locals.currentUser = req.session.user || null;
  res.locals.flashSuccess = req.session.flashSuccess || null;
  res.locals.flashError = req.session.flashError || null;
  delete req.session.flashSuccess;
  delete req.session.flashError;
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
