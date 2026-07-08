const express = require('express');
const auth = require('../middleware/auth');
const optionalAuth = require('../middleware/optionalAuth');
const requireWriteAccess = require('../middleware/requireWriteAccess');
const { createReturn, listReturns, updateReturnStatus } = require('../controllers/returnController');

const router = express.Router();

router.get('/', optionalAuth, listReturns);
router.post('/', createReturn);
router.patch('/:id/status', auth, requireWriteAccess, updateReturnStatus);

module.exports = router;
