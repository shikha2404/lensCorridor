const express = require('express');
const optionalAuth = require('../middleware/optionalAuth');
const { cancelRepair, createRepair, listRepairs } = require('../controllers/repairController');

const router = express.Router();

router.get('/', optionalAuth, listRepairs);
router.post('/', createRepair);
router.patch('/:id/cancel', cancelRepair);

module.exports = router;
