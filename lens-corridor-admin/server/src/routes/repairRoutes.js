const express = require('express');
const auth = require('../middleware/auth');
const optionalAuth = require('../middleware/optionalAuth');
const requireWriteAccess = require('../middleware/requireWriteAccess');
const { cancelRepair, createRepair, listRepairs, updateRepairStatus } = require('../controllers/repairController');

const router = express.Router();

router.get('/', optionalAuth, listRepairs);
router.post('/', createRepair);
router.patch('/:id/status', auth, requireWriteAccess, updateRepairStatus);
router.patch('/:id/cancel', cancelRepair);

module.exports = router;
