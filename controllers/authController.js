const userModel = require('../models/userModel');

exports.showLogin = (req, res) => {
  if (req.session.user) return res.redirect('/');
  res.render('auth/login', { title: 'Đăng nhập - UED DocShare' });
};

exports.login = async (req, res) => {
  const email = (req.body.email || '').trim().toLowerCase();
  const password = req.body.password || '';
  try {
    const user = await userModel.findByEmail(email);
    if (!user) {
      await userModel.logLoginAttempt({
        email,
        status: 'FAILED',
        ip: req.ip,
        userAgent: req.headers['user-agent']
      });
      req.session.flashError = 'Email không tồn tại trong hệ thống.';
      return res.redirect('/login');
    }

    if (user.trang_thai === 'LOCKED') {
      req.session.flashError = 'Tài khoản của bạn đang bị khóa. Vui lòng liên hệ quản trị viên.';
      return res.redirect('/login');
    }

    if (user.khoa_den_luc && new Date(user.khoa_den_luc) > new Date()) {
      const unlockTime = new Date(user.khoa_den_luc).toLocaleTimeString('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh'
      });
      req.session.flashError = `Tài khoản tạm thời bị khóa do nhập sai mật khẩu nhiều lần. Vui lòng thử lại sau ${unlockTime} (giờ VN).`;
      return res.redirect('/login');
    }

    const valid = userModel.verifyPassword(password, user.mat_khau_hash);
    if (!valid) {
      const failures = await userModel.recordFailedLogin(user.id_tai_khoan, user.so_lan_sai);
      await userModel.logLoginAttempt({
        id_tai_khoan: user.id_tai_khoan,
        email,
        status: 'FAILED',
        ip: req.ip,
        userAgent: req.headers['user-agent']
      });
      req.session.flashError =
        failures >= 5
          ? 'Bạn đã nhập sai mật khẩu 5 lần. Tài khoản tạm khóa trong 5 phút.'
          : 'Mật khẩu không chính xác.';
      return res.redirect('/login');
    }

    await userModel.resetLoginFailures(user.id_tai_khoan);

    const sessionUser = {
      id_tai_khoan: user.id_tai_khoan,
      email: user.email,
      ma_vai_tro: user.ma_vai_tro,
      ten_vai_tro: user.ten_vai_tro,
      ho_ten: user.ho_ten || user.email,
      ma_sinh_vien: user.ma_sinh_vien || 'N/A',
      lop_sinh_hoat: user.lop_sinh_hoat || 'CNTT-UED'
    };

    await userModel.logLoginAttempt({
      id_tai_khoan: user.id_tai_khoan,
      email: user.email,
      status: 'SUCCESS',
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    req.session.regenerate((regenErr) => {
      if (regenErr) {
        req.session.user = sessionUser;
        req.session.flashSuccess = `Chào mừng ${sessionUser.ho_ten} quay trở lại UED DocShare!`;
        return res.redirect('/');
      }
      req.session.user = sessionUser;
      req.session.flashSuccess = `Chào mừng ${sessionUser.ho_ten} quay trở lại UED DocShare!`;
      res.redirect('/');
    });
  } catch (err) {
    console.error(err);
    req.session.flashError = 'Lỗi kết nối cơ sở dữ liệu khi đăng nhập.';
    res.redirect('/login');
  }
};

exports.showRegister = (req, res) => {
  if (req.session.user) return res.redirect('/');
  res.render('auth/register', { title: 'Đăng ký tài khoản Sinh viên - UED DocShare' });
};

exports.register = async (req, res) => {
  const {
    ho_ten,
    ma_sinh_vien,
    lop_sinh_hoat,
    khoa_hoc,
    chuyen_nganh,
    email,
    password,
    confirm_password
  } = req.body;
  try {
    if (!ho_ten || !ma_sinh_vien || !lop_sinh_hoat || !email || !password) {
      req.session.flashError = 'Vui lòng điền đầy đủ tất cả các trường bắt buộc.';
      return res.redirect('/register');
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      req.session.flashError = 'Địa chỉ email không hợp lệ.';
      return res.redirect('/register');
    }

    if (password !== confirm_password) {
      req.session.flashError = 'Mật khẩu xác nhận không khớp.';
      return res.redirect('/register');
    }
    if (password.length < 6) {
      req.session.flashError = 'Mật khẩu phải có ít nhất 6 ký tự.';
      return res.redirect('/register');
    }

    const existing = await userModel.findByEmail(cleanEmail);
    if (existing) {
      req.session.flashError = 'Email này đã được đăng ký tài khoản.';
      return res.redirect('/register');
    }

    await userModel.createStudentAccount({
      email: cleanEmail,
      password,
      ma_sinh_vien,
      ho_ten,
      lop_sinh_hoat,
      khoa_hoc,
      chuyen_nganh
    });

    req.session.flashSuccess = 'Đăng ký tài khoản thành công! Hãy đăng nhập để bắt đầu chia sẻ tài liệu.';
    res.redirect('/login');
  } catch (err) {
    console.error(err);
    if (err.code === 'ER_DUP_ENTRY') {
      req.session.flashError = 'Email hoặc Mã sinh viên đã tồn tại trong hệ thống.';
    } else {
      req.session.flashError = 'Có lỗi xảy ra khi tạo tài khoản: ' + err.message;
    }
    res.redirect('/register');
  }
};

exports.logout = async (req, res) => {
  if (req.session.user) {
    await userModel.logLoginAttempt({
      id_tai_khoan: req.session.user.id_tai_khoan,
      email: req.session.user.email,
      status: 'LOGOUT',
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });
  }
  req.session.destroy(() => {
    res.redirect('/login');
  });
};
