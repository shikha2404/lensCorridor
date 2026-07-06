const express = require('express')
const multer = require('multer')


const auth = require('../middleware/auth')
const requireWriteAccess = require('../middleware/requireWriteAccess')
const {
    listFrameShapes,
    updateFrameShape,
    uploadFrameShapeImage,
} = require('../controllers/frameShapeController')

const router = express.Router()

// GET /api/frame-shapes
router.get('/', listFrameShapes)

// PUT /api/frame-shapes/:id (admin updates image/url/title/metadata)
router.put('/:id', auth, requireWriteAccess, updateFrameShape)

// POST /api/frame-shapes/:id/image (admin uploads image)
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
    fileFilter: (req, file, cb) => {
        const ok = file.mimetype && file.mimetype.startsWith('image/')
        cb(ok ? null : new Error('Only image uploads are allowed'), ok)
    },
})

router.post('/:id/image', auth, requireWriteAccess, upload.single('image'), uploadFrameShapeImage)

module.exports = router


