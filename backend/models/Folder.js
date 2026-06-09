const mongoose = require('mongoose');

const FolderSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  parent: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Folder',
    default: null
  },
  owner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  ancestors: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Folder'
  }]
}, { timestamps: true });

module.exports = mongoose.model('Folder', FolderSchema);
