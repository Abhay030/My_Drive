const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const auth = require('../middleware/auth');
const Folder = require('../models/Folder');
const Image = require('../models/Image');

// @route   POST api/folders
// @desc    Create a new folder
// @access  Private
router.post('/', auth, async (req, res) => {
  const { name, parent } = req.body;

  if (!name) {
    return res.status(400).json({ msg: 'Folder name is required' });
  }

  try {
    let ancestors = [];

    // If parent is provided, verify it exists and get its ancestors
    if (parent) {
      const parentFolder = await Folder.findOne({ _id: parent, owner: req.user.id });
      if (!parentFolder) {
        return res.status(404).json({ msg: 'Parent folder not found' });
      }
      ancestors = [...parentFolder.ancestors, parentFolder._id];
    }

    const newFolder = new Folder({
      name,
      parent: parent || null,
      owner: req.user.id,
      ancestors
    });

    const folder = await newFolder.save();
    res.json(folder);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server error');
  }
});

// @route   GET api/folders
// @desc    Get root folders and images (when no parent query is passed)
//          or items inside a specific parent folder
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const parentId = req.query.parent === 'null' || !req.query.parent ? null : req.query.parent;

    // Get folders at this level
    const folders = await Folder.find({ owner: req.user.id, parent: parentId });

    // Calculate sizes for each folder at this level
    // Size is the sum of sizes of all images that have this folder in their ancestors
    const foldersWithSizes = await Promise.all(
      folders.map(async (folder) => {
        const sizeResult = await Image.aggregate([
          { 
            $match: { 
              owner: new mongoose.Types.ObjectId(req.user.id), 
              ancestors: folder._id 
            } 
          },
          { 
            $group: { 
              _id: null, 
              totalSize: { $sum: '$size' } 
            } 
          }
        ]);
        const totalSize = sizeResult.length > 0 ? sizeResult[0].totalSize : 0;
        return {
          ...folder.toObject(),
          size: totalSize
        };
      })
    );

    // Get images at this level (data field excluded for performance)
    const images = await Image.find({ owner: req.user.id, folder: parentId }).select('-data');

    res.json({
      folders: foldersWithSizes,
      images
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server error');
  }
});

// @route   GET api/folders/:id
// @desc    Get folder details (metadata, breadcrumbs, subfolders, and images)
// @access  Private
router.get('/:id', auth, async (req, res) => {
  try {
    const folder = await Folder.findOne({ _id: req.params.id, owner: req.user.id });
    if (!folder) {
      return res.status(404).json({ msg: 'Folder not found' });
    }

    // Get breadcrumbs: query all folders in ancestors array and order them correctly
    const ancestorsList = await Folder.find({
      _id: { $in: folder.ancestors },
      owner: req.user.id
    });
    
    // Sort to match the hierarchy order
    const breadcrumbs = folder.ancestors.map(ancId => 
      ancestorsList.find(anc => anc._id.toString() === ancId.toString())
    ).filter(Boolean);

    // Get subfolders at this level
    const folders = await Folder.find({ owner: req.user.id, parent: folder._id });
    const foldersWithSizes = await Promise.all(
      folders.map(async (f) => {
        const sizeResult = await Image.aggregate([
          { 
            $match: { 
              owner: new mongoose.Types.ObjectId(req.user.id), 
              ancestors: f._id 
            } 
          },
          { 
            $group: { 
              _id: null, 
              totalSize: { $sum: '$size' } 
            } 
          }
        ]);
        const totalSize = sizeResult.length > 0 ? sizeResult[0].totalSize : 0;
        return {
          ...f.toObject(),
          size: totalSize
        };
      })
    );

    // Get images at this level
    const images = await Image.find({ owner: req.user.id, folder: folder._id }).select('-data');

    res.json({
      folder,
      breadcrumbs,
      folders: foldersWithSizes,
      images
    });
  } catch (err) {
    console.error(err.message);
    if (err.kind === 'ObjectId') {
      return res.status(404).json({ msg: 'Folder not found' });
    }
    res.status(500).send('Server error');
  }
});

// @route   DELETE api/folders/:id
// @desc    Delete folder and all its nested subfolders and images
// @access  Private
router.delete('/:id', auth, async (req, res) => {
  try {
    const folder = await Folder.findOne({ _id: req.params.id, owner: req.user.id });
    if (!folder) {
      return res.status(404).json({ msg: 'Folder not found' });
    }

    // Delete all child images that have this folder in their ancestors, or are in this folder directly
    await Image.deleteMany({
      owner: req.user.id,
      $or: [
        { folder: folder._id },
        { ancestors: folder._id }
      ]
    });

    // Delete all child folders that have this folder in their ancestors
    await Folder.deleteMany({
      owner: req.user.id,
      ancestors: folder._id
    });

    // Delete the folder itself
    await folder.deleteOne();

    res.json({ msg: 'Folder and all contents deleted successfully' });
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server error');
  }
});

module.exports = router;
