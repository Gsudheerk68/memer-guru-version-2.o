
import express from 'express'
import multer from 'multer'
import Template from '../models/Template.js'
import { storage, cloudinary } from '../config/cloudinary.js'
import { protect } from '../middleware/auth.js'

const router = express.Router()
const upload = multer({ storage })

// Video transformation only. Images should remain untransformed.
const VIDEO_TRANSFORM = {
  width: 1080,
  height: 1920,
  crop: 'limit'
}

// GET all templates
router.get('/', async (req, res) => {console.log('Templates API response:', res.data)
  try {
    const templates = await Template.find()
      .populate('uploadedBy', 'name avatar')
      .sort({ createdAt: -1 })

    res.json(templates)
  } catch (error) {
    console.error('Fetch templates error:', error)

    res.status(500).json({
      message: 'Failed to fetch templates.'
    })
  }
})

// UPLOAD template
router.post('/upload', protect, upload.single('media'), async (req, res) => {
  try {
    const { movie, actor, dialogue, mediaLink } = req.body

    if (!movie || !actor || !dialogue) {
      return res.status(400).json({
        message: 'movie, actor, and dialogue are required.'
      })
    }

    let mediaUrl = ''
    let mediaType = 'image'

    if (req.file) {
      // Uploaded through Multer / CloudinaryStorage
      mediaUrl = req.file.path

      mediaType = req.file.mimetype.startsWith('video/')
        ? 'video'
        : 'image'

    } else if (mediaLink) {
      const isYouTube =
        /youtube\.com|youtu\.be/i.test(mediaLink)

      const isVideo =
        /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(mediaLink)

      if (isYouTube) {
        // Store YouTube URL directly
        mediaUrl = mediaLink
        mediaType = 'youtube'

      } else {
        // Upload external media URL to Cloudinary
        const result = await cloudinary.uploader.upload(mediaLink, {
          folder: 'memers-guru',
          resource_type: isVideo ? 'video' : 'image',

          ...(isVideo
            ? { transformation: [VIDEO_TRANSFORM] }
            : {})
        })

        mediaUrl = result.secure_url
        mediaType = isVideo ? 'video' : 'image'
      }

    } else {
      return res.status(400).json({
        message: 'Please upload a file or provide a media link.'
      })
    }

    const template = await Template.create({
      movie,
      actor,
      dialogue,
      mediaUrl,
      mediaType,
      uploadedBy: req.user._id
    })

    res.status(201).json(template)

  } catch (error) {
    console.error('Template upload error:', error)

    res.status(500).json({
      message: error.message
    })
  }
})

// GET templates uploaded by the logged-in user
router.get('/my', protect, async (req, res) => {
  try {
    const templates = await Template.find({
      uploadedBy: req.user._id
    }).sort({ createdAt: -1 })

    res.json(templates)
  } catch (error) {
    res.status(500).json({
      message: 'Failed to fetch your templates.'
    })
  }
})


// UPDATE template
router.put('/:id', protect, async (req, res) => {
  try {
    const template = await Template.findById(req.params.id)

    if (!template) {
      return res.status(404).json({
        message: 'Template not found.'
      })
    }

    if (template.uploadedBy?.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        message: 'Not authorized.'
      })
    }

    const { movie, actor, dialogue } = req.body

    const updated = await Template.findByIdAndUpdate(
      req.params.id,
      { movie, actor, dialogue },
      { new: true, runValidators: true }
    )

    res.json(updated)

  } catch (error) {
    console.error('Update template error:', error)

    res.status(500).json({
      message: error.message
    })
  }
})

// DELETE template
router.delete('/:id', protect, async (req, res) => {
  try {
    const template = await Template.findById(req.params.id)

    if (!template) {
      return res.status(404).json({
        message: 'Template not found.'
      })
    }

    if (template.uploadedBy?.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        message: 'Not authorized.'
      })
    }

    // Delete Cloudinary media (not YouTube links)
    if (template.mediaType !== 'youtube') {
      const urlParts = template.mediaUrl.split('/')
      const filename = urlParts[urlParts.length - 1].split('.')[0]
      const publicId = `memers-guru/${filename}`

      const resourceType =
        template.mediaType === 'video' ? 'video' : 'image'

      await cloudinary.uploader.destroy(publicId, {
        resource_type: resourceType
      })
    }

    await Template.findByIdAndDelete(req.params.id)

    res.json({
      message: 'Template deleted.'
    })

  } catch (error) {
    console.error('Delete template error:', error)

    res.status(500).json({
      message: error.message
    })
  }
})

// LIKE template
router.post('/:id/like', async (req, res) => {
  try {
    const template = await Template.findByIdAndUpdate(
      req.params.id,
      { $inc: { likes: 1 } },
      { new: true }
    )

    if (!template) {
      return res.status(404).json({
        message: 'Template not found.'
      })
    }

    res.json(template)

  } catch (error) {
    res.status(500).json({
      message: error.message
    })
  }
})



// INCREMENT template views
router.post('/:id/view', async (req, res) => {
  try {
    const template = await Template.findByIdAndUpdate(
      req.params.id,
      { $inc: { views: 1 } },
      { new: true }
    )

    if (!template) {
      return res.status(404).json({
        message: 'Template not found.'
      })
    }

    res.json(template)

  } catch (error) {
    res.status(500).json({
      message: error.message
    })
  }
})

export default router
