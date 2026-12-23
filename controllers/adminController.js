const fs = require('fs');
const courseModel = require('../models/courseModel');
const documentModel = require('../models/documentModel');
const userModel = require('../models/userModel');
const { parsePositiveInt } = require('../utils/validators');
const { resolveDocumentFilePath } = require('../utils/storagePaths');

function removePhysicalFileSafe(doc) {
  try {
    const filePath = resolveDocumentFilePath(doc);
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch (e) {
    console.warn('[CLEANUP] Không thể xóa tệp vật lý:', e.message);
  }
}

exports.dashboard = async (req, res) => {
  try {
    const statusFilter = (req.query.status || '').toUpperCase();
    const roleFilter = (req.query.role || '').toUpperCase();
    const qUser = (req.query.q_user || '').trim();
    const qDoc = (req.query.q_doc || '').trim();

    const [documents, courses, semesters, stats, users, roles, systemLogs, loginLogs, modHistory] = await Promise.all([
      documentModel.getAllDocumentsForAdmin(statusFilter),
      courseModel.getAllCoursesForAdmin(),
      courseModel.getAllSemesters(),
      documentModel.getSystemStats(),
      userModel.getAllUsersForAdmin(),
      userModel.getAllRoles(),
      userModel.getSystemLogs(60),
      userModel.getLoginLogs(60),
      documentModel.getModerationHistory(40)
    ]);

    let filteredUsers = users;
    if (roleFilter && ['ADMIN', 'MODERATOR', 'STUDENT'].includes(roleFilter)) {
      filteredUsers = filteredUsers.filter((u) => u.ma_vai_tro === roleFilter);
    }
    if (qUser) {
      const kw = qUser.toLowerCase();
      filteredUsers = filteredUsers.filter((u) =>
        `${u.ho_ten || ''} ${u.email || ''} ${u.ma_sinh_vien || ''} ${u.lop_sinh_hoat || ''}`.toLowerCase().includes(kw)
      );
    }

    let filteredDocs = documents;
    if (qDoc) {
      const kw = qDoc.toLowerCase();
      filteredDocs = filteredDocs.filter((d) =>
        `${d.tieu_de || ''} ${d.ma_hoc_phan || ''} ${d.ten_hoc_phan || ''} ${d.ten_nguoi_dang || ''}`.toLowerCase().includes(kw)
      );
    }

    res.render('admin/dashboard', {
      title: 'Trung tâm Quản trị Hệ thống (ADMIN) - UED DocShare',
      documents: filteredDocs,
      allDocsCount: documents.length,
      courses,
      semesters,
      stats,
      users: filteredUsers,
      allUsersCount: users.length,
      roles,
      systemLogs,
      loginLogs,
      modHistory,
      statusFilter,
      roleFilter,
      qUser,
      qDoc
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
      return res.redirect('/admin#docs');
    }
    if (!['APPROVED', 'REJECTED', 'HIDDEN'].includes(hanh_dong)) {
      req.session.flashError = 'Hành động kiểm duyệt không hợp lệ.';
      return res.redirect('/admin#docs');
    }

    await documentModel.moderateDocument({
      id_tai_lieu: id,
      id_nguoi_duyet: req.session.user.id_tai_khoan,
      hanh_dong,
      ghi_chu_ly_do
    });

    await userModel.logSystemAction({
      id_tai_khoan: req.session.user.id_tai_khoan,
      ma_module: 'DOCUMENT',
      hanh_dong: `ADMIN_${hanh_dong}`,
      doi_tuong_tac_dong: `TaiLieu#${id}`,
      chi_tiet: ghi_chu_ly_do || `Admin chuyển trạng thái tài liệu #${id} sang ${hanh_dong}`,
      ip: req.ip
    });

    const msgMap = {
      APPROVED: 'Đã duyệt xuất bản tài liệu thành công!',
      REJECTED: 'Đã từ chối tài liệu.',
      HIDDEN: 'Đã ẩn tài liệu khỏi danh sách công khai.'
    };
    req.session.flashSuccess = msgMap[hanh_dong];
    res.redirect('/admin#docs');
  } catch (err) {
    console.error(err);
    req.session.flashError = 'Lỗi khi kiểm duyệt tài liệu: ' + err.message;
    res.redirect('/admin#docs');
  }
};

exports.deleteDocument = async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  const wantsJson = req.get('Accept')?.includes('application/json') || req.xhr;
  try {
    if (!id) {
      if (wantsJson) return res.status(400).json({ ok: false, message: 'ID tài liệu không hợp lệ.' });
      req.session.flashError = 'ID tài liệu không hợp lệ.';
      return res.redirect('/admin#docs');
    }
    const doc = await documentModel.getDocumentById(id);
    if (!doc) {
      if (wantsJson) return res.status(404).json({ ok: false, message: 'Không tìm thấy tài liệu.' });
      req.session.flashError = 'Không tìm thấy tài liệu cần xóa.';
      return res.redirect('/admin#docs');
    }

    await documentModel.deleteDocumentById(id);
    removePhysicalFileSafe(doc);

    await userModel.logSystemAction({
      id_tai_khoan: req.session.user.id_tai_khoan,
      ma_module: 'DOCUMENT',
      hanh_dong: 'DELETE_PERMANENT',
      doi_tuong_tac_dong: `TaiLieu#${id}`,
      chi_tiet: `Xóa vĩnh viễn tài liệu "${doc.tieu_de}" (${doc.ma_hoc_phan}) của ${doc.ten_nguoi_dang}`,
      ip: req.ip
    });

    if (wantsJson) {
      return res.json({ ok: true, message: 'Đã xóa vĩnh viễn tài liệu khỏi hệ thống.' });
    }
    req.session.flashSuccess = 'Đã xóa vĩnh viễn tài liệu khỏi hệ thống.';
    res.redirect('/admin#docs');
  } catch (err) {
    console.error(err);
    if (wantsJson) return res.status(500).json({ ok: false, message: 'Không thể xóa tài liệu: ' + err.message });
    req.session.flashError = 'Không thể xóa tài liệu: ' + err.message;
    res.redirect('/admin#docs');
  }
};

exports.createCourse = async (req, res) => {
  const { id_hoc_ky, ma_hoc_phan, ten_hoc_phan, so_tin_chi, mo_ta } = req.body;
  try {
    if (!ma_hoc_phan || !ten_hoc_phan) {
      req.session.flashError = 'Vui lòng nhập Mã học phần và Tên học phần.';
      return res.redirect('/admin#courses');
    }
    const newId = await courseModel.createCourse({ id_hoc_ky, ma_hoc_phan, ten_hoc_phan, so_tin_chi, mo_ta });
    await userModel.logSystemAction({
      id_tai_khoan: req.session.user.id_tai_khoan,
      ma_module: 'COURSE',
      hanh_dong: 'CREATE_COURSE',
      doi_tuong_tac_dong: ma_hoc_phan.trim().toUpperCase(),
      chi_tiet: `Thêm học phần #${newId}: ${ma_hoc_phan.trim().toUpperCase()} - ${ten_hoc_phan.trim()}`,
      ip: req.ip
    });
    req.session.flashSuccess = `Đã thêm học phần ${ma_hoc_phan.toUpperCase()} - ${ten_hoc_phan}!`;
    res.redirect('/admin#courses');
  } catch (err) {
    console.error(err);
    req.session.flashError =
      err.code === 'ER_DUP_ENTRY'
        ? 'Mã học phần này đã tồn tại.'
        : 'Lỗi thêm học phần: ' + err.message;
    res.redirect('/admin#courses');
  }
};

exports.updateCourse = async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  const { id_hoc_ky, ma_hoc_phan, ten_hoc_phan, so_tin_chi, mo_ta } = req.body;
  try {
    if (!id || !ma_hoc_phan || !ten_hoc_phan) {
      req.session.flashError = 'Mã học phần và Tên học phần không được để trống.';
      return res.redirect('/admin#courses');
    }
    await courseModel.updateCourse(id, { id_hoc_ky, ma_hoc_phan, ten_hoc_phan, so_tin_chi, mo_ta });
    await userModel.logSystemAction({
      id_tai_khoan: req.session.user.id_tai_khoan,
      ma_module: 'COURSE',
      hanh_dong: 'UPDATE_COURSE',
      doi_tuong_tac_dong: ma_hoc_phan.trim().toUpperCase(),
      chi_tiet: `Cập nhật thông tin học phần #${id}: ${ma_hoc_phan.trim().toUpperCase()} - ${ten_hoc_phan.trim()}`,
      ip: req.ip
    });
    req.session.flashSuccess = `Đã cập nhật học phần ${ma_hoc_phan.toUpperCase()}.`;
    res.redirect('/admin#courses');
  } catch (err) {
    console.error(err);
    req.session.flashError =
      err.code === 'ER_DUP_ENTRY'
        ? 'Mã học phần bị trùng với học phần khác.'
        : 'Lỗi cập nhật học phần: ' + err.message;
    res.redirect('/admin#courses');
  }
};

exports.toggleCourseStatus = async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  const nextStatus = Number(req.body.trang_thai) ? 1 : 0;
  try {
    if (!id) {
      req.session.flashError = 'ID học phần không hợp lệ.';
      return res.redirect('/admin#courses');
    }
    await courseModel.toggleCourseStatus(id, nextStatus);
    await userModel.logSystemAction({
      id_tai_khoan: req.session.user.id_tai_khoan,
      ma_module: 'COURSE',
      hanh_dong: nextStatus ? 'ENABLE_COURSE' : 'DISABLE_COURSE',
      doi_tuong_tac_dong: `HocPhan#${id}`,
      chi_tiet: nextStatus ? `Kích hoạt lại học phần #${id}` : `Tạm ẩn học phần #${id}`,
      ip: req.ip
    });
    req.session.flashSuccess = nextStatus ? 'Đã kích hoạt lại học phần.' : 'Đã tạm ẩn học phần khỏi danh mục công khai.';
    res.redirect('/admin#courses');
  } catch (err) {
    console.error(err);
    req.session.flashError = 'Lỗi cập nhật trạng thái học phần: ' + err.message;
    res.redirect('/admin#courses');
  }
};

exports.getUserHistoryApi = async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  try {
    if (!id) {
      return res.status(400).json({ ok: false, message: 'ID thành viên không hợp lệ.' });
    }
    const history = await userModel.getUserActivityHistory(id);
    if (!history) {
      return res.status(404).json({ ok: false, message: 'Không tìm thấy tài khoản thành viên.' });
    }
    return res.json({ ok: true, data: history });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ ok: false, message: 'Không thể tải lịch sử hoạt động: ' + err.message });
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
    if (id === Number(req.session.user.id_tai_khoan)) {
      req.session.flashError = 'Không thể tự khóa tài khoản đang đăng nhập.';
      return res.redirect('/admin#users');
    }
    if (!['ACTIVE', 'LOCKED'].includes(trang_thai)) {
      req.session.flashError = 'Trạng thái tài khoản không hợp lệ.';
      return res.redirect('/admin#users');
    }
    await userModel.updateUserStatus(id, trang_thai);
    await userModel.logSystemAction({
      id_tai_khoan: req.session.user.id_tai_khoan,
      ma_module: 'USER',
      hanh_dong: trang_thai === 'LOCKED' ? 'LOCK_USER' : 'UNLOCK_USER',
      doi_tuong_tac_dong: `TaiKhoan#${id}`,
      chi_tiet: trang_thai === 'LOCKED' ? `Khóa tài khoản #${id}` : `Mở khóa tài khoản #${id}`,
      ip: req.ip
    });
    req.session.flashSuccess =
      trang_thai === 'LOCKED' ? 'Đã khóa tài khoản thành viên.' : 'Đã mở khóa tài khoản thành viên.';
    res.redirect('/admin#users');
  } catch (err) {
    console.error(err);
    req.session.flashError = 'Lỗi cập nhật trạng thái tài khoản: ' + err.message;
    res.redirect('/admin#users');
  }
};

exports.updateUserRole = async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  const id_vai_tro = parsePositiveInt(req.body.id_vai_tro);
  try {
    if (!id || !id_vai_tro) {
      req.session.flashError = 'Thông tin phân quyền không hợp lệ.';
      return res.redirect('/admin#users');
    }
    if (id === Number(req.session.user.id_tai_khoan)) {
      req.session.flashError = 'Không thể tự thay đổi vai trò của tài khoản đang đăng nhập.';
      return res.redirect('/admin#users');
    }
    const roles = await userModel.getAllRoles();
    const targetRole = roles.find((r) => Number(r.id_vai_tro) === id_vai_tro);
    if (!targetRole) {
      req.session.flashError = 'Vai trò được chọn không hợp lệ.';
      return res.redirect('/admin#users');
    }
    await userModel.updateUserRole(id, id_vai_tro);
    await userModel.logSystemAction({
      id_tai_khoan: req.session.user.id_tai_khoan,
      ma_module: 'RBAC',
      hanh_dong: 'CHANGE_ROLE',
      doi_tuong_tac_dong: `TaiKhoan#${id}`,
      chi_tiet: `Đổi vai trò tài khoản #${id} thành ${targetRole.ma_vai_tro} (${targetRole.ten_vai_tro})`,
      ip: req.ip
    });
    req.session.flashSuccess = `Đã cập nhật vai trò tài khoản thành ${targetRole.ten_vai_tro} (${targetRole.ma_vai_tro}).`;
    res.redirect('/admin#users');
  } catch (err) {
    console.error(err);
    req.session.flashError = 'Lỗi phân quyền tài khoản: ' + err.message;
    res.redirect('/admin#users');
  }
};

exports.deleteUser = async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  const { ly_do_xoa } = req.body;
  try {
    if (!id) {
      req.session.flashError = 'ID tài khoản không hợp lệ.';
      return res.redirect('/admin#users');
    }
    if (id === Number(req.session.user.id_tai_khoan)) {
      req.session.flashError = 'Không thể tự xóa tài khoản Quản trị viên đang đăng nhập.';
      return res.redirect('/admin#users');
    }

    const targetUser = await userModel.getUserByIdForAdmin(id);
    if (!targetUser) {
      req.session.flashError = 'Không tìm thấy tài khoản cần xóa.';
      return res.redirect('/admin#users');
    }
    if (targetUser.ma_vai_tro === 'ADMIN') {
      const adminCount = await userModel.countAdmins();
      if (adminCount <= 1) {
        req.session.flashError = 'Không thể xóa tài khoản Quản trị viên (ADMIN) duy nhất của hệ thống.';
        return res.redirect('/admin#users');
      }
    }

    const deletedDocs = await userModel.deleteUserAccount(id);
    for (const d of deletedDocs) {
      removePhysicalFileSafe(d);
    }

    await userModel.logSystemAction({
      id_tai_khoan: req.session.user.id_tai_khoan,
      ma_module: 'USER',
      hanh_dong: 'DELETE_USER',
      doi_tuong_tac_dong: `TaiKhoan#${id}`,
      chi_tiet: `Xóa vĩnh viễn thành viên "${targetUser.ho_ten || targetUser.email}" (${targetUser.email}) cùng ${deletedDocs.length} tài liệu đã đăng. Lý do: ${(ly_do_xoa || 'Vi phạm quy định cộng đồng').trim()}`,
      ip: req.ip
    });

    req.session.flashSuccess = `Đã xóa vĩnh viễn thành viên ${targetUser.ho_ten || targetUser.email} (và ${deletedDocs.length} tài liệu liên quan).`;
    res.redirect('/admin#users');
  } catch (err) {
    console.error(err);
    req.session.flashError = 'Không thể xóa tài khoản thành viên: ' + err.message;
    res.redirect('/admin#users');
  }
};
