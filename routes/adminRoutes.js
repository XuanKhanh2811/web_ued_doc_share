const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const { requireStaff } = require('../middlewares/authMiddleware');

router.get('/', requireStaff, adminController.dashboard);
router.post('/documents/:id/moderate', requireStaff, adminController.moderate);
router.post('/documents/:id/delete', requireStaff, adminController.deleteDocument);
router.post('/courses', requireStaff, adminController.createCourse);
router.post('/users/:id/status', requireStaff, adminController.toggleUserStatus);

module.exports = router;
