const express = require('express');
const router = express.Router();
const documentController = require('../controllers/documentController');
const { requireAuth } = require('../middlewares/authMiddleware');
const upload = require('../middlewares/uploadMiddleware');

router.get('/', documentController.index);
router.get('/documents/upload', requireAuth, documentController.showUploadForm);
router.post('/documents/upload', requireAuth, upload.single('tai_lieu_file'), documentController.uploadDocument);
router.get('/documents/:id', documentController.detail);
router.get('/documents/:id/download', documentController.download);
router.post('/documents/:id/comments', requireAuth, documentController.postComment);
router.post('/documents/:id/rate', requireAuth, documentController.postRating);
router.post('/documents/:id/bookmark', requireAuth, documentController.toggleBookmark);
router.get('/bookshelf', requireAuth, documentController.bookshelf);

module.exports = router;
