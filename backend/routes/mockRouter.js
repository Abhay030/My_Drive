const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const multer = require('multer');

const JWT_SECRET = process.env.JWT_SECRET || 'supersecretkeyfordobbydriveclone';

// Configure Multer memory storage for uploads
const storage = multer.memoryStorage();
const upload = multer({
  storage: storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      return cb(new Error('Only image files are allowed!'), false);
    }
    cb(null, true);
  }
});

// In-Memory Database Arrays
const users = [];
const folders = [];
const images = [];

// Helper to generate IDs
const generateId = () => Math.random().toString(36).substring(2, 11);

// Helper to format bytes
const formatBytes = (bytes) => {
  if (bytes === 0 || !bytes) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

// Auth Middleware
function mockAuth(req, res, next) {
  let token;
  const authHeader = req.header('Authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.split(' ')[1];
  } else if (req.query.token) {
    token = req.query.token;
  }

  if (!token) {
    return res.status(401).json({ msg: 'No token, authorization denied' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    res.status(401).json({ msg: 'Token is not valid' });
  }
}

// ---------------- AUTH ROUTES ----------------

// Signup
router.post('/auth/signup', async (req, res) => {
  const { username, email, password } = req.body;

  if (!username || !email || !password) {
    return res.status(400).json({ msg: 'Please enter all fields' });
  }

  const normalizedEmail = email.toLowerCase();
  const exists = users.find(u => u.username === username || u.email === normalizedEmail);
  if (exists) {
    return res.status(400).json({ msg: 'User already exists with that email or username' });
  }

  try {
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const newUser = {
      _id: generateId(),
      username,
      email: normalizedEmail,
      password: hashedPassword
    };

    users.push(newUser);

    const token = jwt.sign({ id: newUser._id, username: newUser.username }, JWT_SECRET, { expiresIn: '7d' });

    res.json({
      token,
      user: {
        id: newUser._id,
        username: newUser.username,
        email: newUser.email
      }
    });
  } catch (err) {
    res.status(500).json({ msg: 'Server error during signup' });
  }
});

// Login
router.post('/auth/login', async (req, res) => {
  const { usernameOrEmail, password } = req.body;

  if (!usernameOrEmail || !password) {
    return res.status(400).json({ msg: 'Please enter all fields' });
  }

  const query = usernameOrEmail.toLowerCase();
  const user = users.find(u => u.email === query || u.username === usernameOrEmail);
  if (!user) {
    return res.status(400).json({ msg: 'Invalid Credentials' });
  }

  try {
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ msg: 'Invalid Credentials' });
    }

    const token = jwt.sign({ id: user._id, username: user.username }, JWT_SECRET, { expiresIn: '7d' });

    res.json({
      token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email
      }
    });
  } catch (err) {
    res.status(500).json({ msg: 'Server error during login' });
  }
});

// Get Me
router.get('/auth/me', mockAuth, (req, res) => {
  const user = users.find(u => u._id === req.user.id);
  if (!user) return res.status(404).json({ msg: 'User not found' });
  
  const userResponse = { ...user };
  delete userResponse.password;
  res.json(userResponse);
});

// ---------------- FOLDER ROUTES ----------------

// Helper to compute size of a folder
function calculateFolderSize(folderId, userId) {
  // Find all images belonging to userId where ancestors list contains folderId
  const folderImages = images.filter(img => 
    img.owner === userId && img.ancestors.includes(folderId)
  );
  return folderImages.reduce((sum, img) => sum + img.size, 0);
}

// Create Folder
router.post('/folders', mockAuth, (req, res) => {
  const { name, parent } = req.body;
  if (!name) return res.status(400).json({ msg: 'Folder name is required' });

  let ancestors = [];
  const parentId = parent || null;

  if (parentId) {
    const parentFolder = folders.find(f => f._id === parentId && f.owner === req.user.id);
    if (!parentFolder) {
      return res.status(404).json({ msg: 'Parent folder not found' });
    }
    ancestors = [...parentFolder.ancestors, parentFolder._id];
  }

  const newFolder = {
    _id: generateId(),
    name,
    parent: parentId,
    owner: req.user.id,
    ancestors,
    createdAt: new Date().toISOString()
  };

  folders.push(newFolder);
  res.json(newFolder);
});

// Get List (folders and images at current level)
router.get('/folders', mockAuth, (req, res) => {
  const parentId = req.query.parent === 'null' || !req.query.parent ? null : req.query.parent;

  // Filter folders at this level
  const currentFolders = folders.filter(f => f.owner === req.user.id && f.parent === parentId);
  const foldersWithSizes = currentFolders.map(f => ({
    ...f,
    size: calculateFolderSize(f._id, req.user.id)
  }));

  // Filter images at this level (exclude raw data)
  const currentImages = images
    .filter(img => img.owner === req.user.id && img.folder === parentId)
    .map(img => {
      const imgMeta = { ...img };
      delete imgMeta.data;
      return imgMeta;
    });

  res.json({
    folders: foldersWithSizes,
    images: currentImages
  });
});

// Get Folder Details (including breadcrumbs)
router.get('/folders/:id', mockAuth, (req, res) => {
  const folder = folders.find(f => f._id === req.params.id && f.owner === req.user.id);
  if (!folder) return res.status(404).json({ msg: 'Folder not found' });

  // Map ancestors to folder objects
  const breadcrumbs = folder.ancestors
    .map(ancId => folders.find(f => f._id === ancId && f.owner === req.user.id))
    .filter(Boolean);

  // Subfolders
  const currentFolders = folders.filter(f => f.owner === req.user.id && f.parent === folder._id);
  const foldersWithSizes = currentFolders.map(f => ({
    ...f,
    size: calculateFolderSize(f._id, req.user.id)
  }));

  // Images in this folder
  const currentImages = images
    .filter(img => img.owner === req.user.id && img.folder === folder._id)
    .map(img => {
      const imgMeta = { ...img };
      delete imgMeta.data;
      return imgMeta;
    });

  res.json({
    folder,
    breadcrumbs,
    folders: foldersWithSizes,
    images: currentImages
  });
});

// Delete Folder (Cascading delete)
router.delete('/folders/:id', mockAuth, (req, res) => {
  const folderIndex = folders.findIndex(f => f._id === req.params.id && f.owner === req.user.id);
  if (folderIndex === -1) return res.status(404).json({ msg: 'Folder not found' });

  const targetId = req.params.id;

  // Delete all images directly inside or in subfolders
  for (let i = images.length - 1; i >= 0; i--) {
    if (images[i].owner === req.user.id && (images[i].folder === targetId || images[i].ancestors.includes(targetId))) {
      images.splice(i, 1);
    }
  }

  // Delete all child folders
  for (let i = folders.length - 1; i >= 0; i--) {
    if (folders[i].owner === req.user.id && folders[i].ancestors.includes(targetId)) {
      folders.splice(i, 1);
    }
  }

  // Delete target folder
  folders.splice(folderIndex, 1);

  res.json({ msg: 'Folder and all contents deleted successfully' });
});

// ---------------- IMAGE ROUTES ----------------

// Upload Image
router.post('/images', mockAuth, upload.single('image'), (req, res) => {
  const { name, folder } = req.body;
  if (!name) return res.status(400).json({ msg: 'Image name is required' });
  if (!req.file) return res.status(400).json({ msg: 'Please select an image file to upload' });

  const folderId = folder === 'null' || !folder ? null : folder;
  let ancestors = [];

  if (folderId) {
    const parentFolder = folders.find(f => f._id === folderId && f.owner === req.user.id);
    if (!parentFolder) {
      return res.status(404).json({ msg: 'Folder not found' });
    }
    ancestors = [...parentFolder.ancestors, parentFolder._id];
  }

  const newImage = {
    _id: generateId(),
    name,
    data: req.file.buffer,
    contentType: req.file.mimetype,
    size: req.file.size,
    folder: folderId,
    owner: req.user.id,
    ancestors,
    createdAt: new Date().toISOString()
  };

  images.push(newImage);

  const responseImage = { ...newImage };
  delete responseImage.data;

  res.json(responseImage);
});

// Get Raw Image (streams binary data from memory)
router.get('/images/:id', (req, res) => {
  let token;
  const authHeader = req.header('Authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.split(' ')[1];
  } else if (req.query.token) {
    token = req.query.token;
  }

  if (!token) return res.status(401).json({ msg: 'No token, authorization denied' });

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const userId = decoded.id;

    const img = images.find(i => i._id === req.params.id);
    if (!img) return res.status(404).json({ msg: 'Image not found' });
    if (img.owner !== userId) return res.status(403).json({ msg: 'Not authorized' });

    res.set('Content-Type', img.contentType);
    res.send(img.data);
  } catch (err) {
    res.status(401).json({ msg: 'Token invalid' });
  }
});

// Delete Image
router.delete('/images/:id', mockAuth, (req, res) => {
  const index = images.findIndex(img => img._id === req.params.id && img.owner === req.user.id);
  if (index === -1) return res.status(404).json({ msg: 'Image not found' });

  images.splice(index, 1);
  res.json({ msg: 'Image deleted successfully' });
});

// Create default MCP user in memory
function initMcpUser() {
  const exists = users.find(u => u.username === 'mcp_user');
  if (!exists) {
    users.push({
      _id: 'mcp_user_id',
      username: 'mcp_user',
      email: 'mcp_user@dobbydrive.local',
      password: 'mcp_secure_password_123'
    });
  }
}

module.exports = {
  mockRouter: router,
  initMcpUser
};
