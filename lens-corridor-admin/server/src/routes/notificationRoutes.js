const express = require('express');
const optionalAuth = require('../middleware/optionalAuth');
const { listNotifications } = require('../controllers/notificationController');

const router = express.Router();

router.get('/', optionalAuth, listNotifications);

module.exports = router;
