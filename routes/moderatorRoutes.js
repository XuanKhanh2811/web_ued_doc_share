const express = require('express');
const router = express.Router();
const moderatorController = require('../controllers/moderatorController');
const { requireStaff } = require('../middlewares/authMiddleware');

router.get('/', requireStaff, moderatorController.dashboard);
router.post('/documents/:id/moderate', requireStaff, moderatorController.moderateDocument);
router.post('/comments/:id/status', requireStaff, moderatorController.toggleCommentStatus);

module.exports = router;
