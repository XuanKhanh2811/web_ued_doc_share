const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const { requireAdmin } = require('../middlewares/authMiddleware');

router.get('/', requireAdmin, adminController.dashboard);
router.post('/documents/:id/moderate', requireAdmin, adminController.moderate);
router.post('/documents/:id/delete', requireAdmin, adminController.deleteDocument);
router.post('/courses', requireAdmin, adminController.createCourse);
router.post('/courses/:id/update', requireAdmin, adminController.updateCourse);
router.post('/courses/:id/status', requireAdmin, adminController.toggleCourseStatus);
router.get('/users/:id/history', requireAdmin, adminController.getUserHistoryApi);
router.post('/users/:id/status', requireAdmin, adminController.toggleUserStatus);
router.post('/users/:id/role', requireAdmin, adminController.updateUserRole);
router.post('/users/:id/delete', requireAdmin, adminController.deleteUser);

module.exports = router;
