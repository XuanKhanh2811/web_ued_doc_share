const express = require('express');
const router = express.Router();
const documentController = require('../controllers/documentController');
const { requireAuth } = require('../middlewares/authMiddleware');
const upload = require('../middlewares/uploadMiddleware');

router.get('/', documentController.index);
router.get('/api/stats/:type', documentController.statsDetailApi);
router.get('/documents/upload', requireAuth, documentController.showUploadForm);
router.post('/documents/upload', requireAuth, upload.single('tai_lieu_file'), documentController.uploadDocument);
router.get('/documents/:id', documentController.detail);
router.get('/documents/:id/file', documentController.previewFile);
router.get('/documents/:id/pptx-outline', documentController.pptxOutline);
router.get('/documents/:id/ppt-outline', documentController.pptOutline);
router.get('/documents/:id/word-content', documentController.wordContent);
router.get('/documents/:id/office-pdf', documentController.officePdf);
router.get('/documents/:id/download', documentController.download);
router.post('/documents/:id/comments', requireAuth, documentController.postComment);
router.post('/documents/:id/rate', requireAuth, documentController.postRating);
router.post('/documents/:id/bookmark', requireAuth, documentController.toggleBookmark);
router.post('/documents/:id/bookmark-note', requireAuth, documentController.updateBookmarkNote);
router.get('/bookshelf', requireAuth, documentController.bookshelf);

module.exports = router;
