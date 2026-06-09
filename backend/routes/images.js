const express = require('express');
const router = express.Router();
const multer = require('multer');
const jwt = require('jsonwebtoken');
const auth = require('../middleware/auth');
const Folder = require('../models/Folder');
const Image = require('../models/Image');

// Configure Multer memory storage
const storage = multer.memoryStorage();
const upload = multer({
  storage: storage,
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit
  },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      return cb(new Error('Only image files are allowed!'), false);
    }
    cb(null, true);
  }
});

// @route   POST api/images
// @desc    Upload a new image
// @access  Private
router.post('/', auth, upload.single('image'), async (req, res) => {
  const { name, folder } = req.body;

  if (!name) {
    return res.status(400).json({ msg: 'Image name is required' });
  }

  if (!req.file) {
    return res.status(400).json({ msg: 'Please select an image file to upload' });
  }

  try {
    let ancestors = [];
    let folderId = folder === 'null' || !folder ? null : folder;

    // Verify folder exists and belongs to user if folderId is provided
    if (folderId) {
      const parentFolder = await Folder.findOne({ _id: folderId, owner: req.user.id });
      if (!parentFolder) {
        return res.status(404).json({ msg: 'Folder not found' });
      }
      ancestors = [...parentFolder.ancestors, parentFolder._id];
    }

    const newImage = new Image({
      name,
      data: req.file.buffer,
      contentType: req.file.mimetype,
      size: req.file.size,
      folder: folderId,
      owner: req.user.id,
      ancestors
    });

    const image = await newImage.save();

    // Respond with image details (excluding binary data)
    const responseImage = image.toObject();
    delete responseImage.data;

    res.json(responseImage);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server error');
  }
}, (error, req, res, next) => {
  // Handle multer errors
  res.status(400).json({ msg: error.message });
});

// @route   GET api/images/:id
// @desc    Get raw image data for displaying in img tags
// @access  Private (Allows token in headers or as query param ?token=... for img src loading)
router.get('/:id', async (req, res) => {
  let token;

  // Check header
  const authHeader = req.header('Authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.split(' ')[1];
  } else if (req.query.token) {
    // Check query param
    token = req.query.token;
  }

  if (!token) {
    return res.status(401).json({ msg: 'No token, authorization denied' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const userId = decoded.id;

    const image = await Image.findById(req.params.id);
    if (!image) {
      return res.status(404).json({ msg: 'Image not found' });
    }

    // Check ownership
    if (image.owner.toString() !== userId.toString()) {
      return res.status(403).json({ msg: 'Not authorized to view this image' });
    }

    res.set('Content-Type', image.contentType);
    res.send(image.data);
  } catch (err) {
    console.error(err.message);
    res.status(401).json({ msg: 'Token is not valid' });
  }
});

// @route   DELETE api/images/:id
// @desc    Delete an image
// @access  Private
router.delete('/:id', auth, async (req, res) => {
  try {
    const image = await Image.findOne({ _id: req.params.id, owner: req.user.id });
    if (!image) {
      return res.status(404).json({ msg: 'Image not found' });
    }

    await image.deleteOne();
    res.json({ msg: 'Image deleted successfully' });
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server error');
  }
});

module.exports = router;
