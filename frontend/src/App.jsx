import React, { useState, useEffect } from 'react';
import { 
  Folder, 
  Image as ImageIcon, 
  Plus, 
  Upload, 
  LogOut, 
  ChevronRight, 
  FolderPlus, 
  Trash2, 
  Eye, 
  Download, 
  X, 
  HardDrive, 
  User, 
  AlertCircle,
  FileImage,
  Loader
} from 'lucide-react';

const API_BASE = 'http://localhost:5000/api';

function App() {
  // Auth state
  const [token, setToken] = useState(localStorage.getItem('token') || '');
  const [user, setUser] = useState(null);
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'signup'
  const [authForm, setAuthForm] = useState({ username: '', email: '', password: '' });
  
  // App state
  const [currentFolder, setCurrentFolder] = useState(null);
  const [breadcrumbs, setBreadcrumbs] = useState([]);
  const [folders, setFolders] = useState([]);
  const [images, setImages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Modal state
  const [showFolderModal, setShowFolderModal] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showViewerModal, setShowViewerModal] = useState(false);
  const [viewerImage, setViewerImage] = useState(null);

  // Form states
  const [newFolderName, setNewFolderName] = useState('');
  const [uploadName, setUploadName] = useState('');
  const [uploadFile, setUploadFile] = useState(null);
  const [dragActive, setDragActive] = useState(false);

  // Fetch token user info on start
  useEffect(() => {
    if (token) {
      fetchUser();
      fetchDirectory(null);
    }
  }, [token]);

  // Request helper
  const apiRequest = async (endpoint, method = 'GET', body = null, isMultipart = false) => {
    const headers = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    if (!isMultipart) {
      headers['Content-Type'] = 'application/json';
    }

    const config = {
      method,
      headers
    };

    if (body) {
      config.body = isMultipart ? body : JSON.stringify(body);
    }

    const response = await fetch(`${API_BASE}${endpoint}`, config);
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.msg || 'Something went wrong');
    }

    return data;
  };

  const fetchUser = async () => {
    try {
      const data = await apiRequest('/auth/me');
      setUser(data);
    } catch (err) {
      handleLogout();
    }
  };

  const fetchDirectory = async (folderId) => {
    setLoading(true);
    setError(null);
    try {
      const query = folderId ? `?parent=${folderId}` : '';
      if (folderId) {
        // Fetch detailed folder contents including breadcrumbs
        const data = await apiRequest(`/folders/${folderId}`);
        setCurrentFolder(data.folder);
        setBreadcrumbs(data.breadcrumbs || []);
        setFolders(data.folders || []);
        setImages(data.images || []);
      } else {
        // Fetch root level
        const data = await apiRequest('/folders');
        setCurrentFolder(null);
        setBreadcrumbs([]);
        setFolders(data.folders || []);
        setImages(data.images || []);
      }
    } catch (err) {
      setError(err.message || 'Failed to fetch directory contents');
    } finally {
      setLoading(false);
    }
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      if (authMode === 'signup') {
        const data = await apiRequest('/auth/signup', 'POST', {
          username: authForm.username,
          email: authForm.email,
          password: authForm.password
        });
        localStorage.setItem('token', data.token);
        setToken(data.token);
        setUser(data.user);
      } else {
        const data = await apiRequest('/auth/login', 'POST', {
          usernameOrEmail: authForm.email || authForm.username,
          password: authForm.password
        });
        localStorage.setItem('token', data.token);
        setToken(data.token);
        setUser(data.user);
      }
      setAuthForm({ username: '', email: '', password: '' });
    } catch (err) {
      setError(err.message);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    setToken('');
    setUser(null);
    setCurrentFolder(null);
    setFolders([]);
    setImages([]);
    setBreadcrumbs([]);
  };

  const handleCreateFolder = async (e) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    setError(null);
    try {
      await apiRequest('/folders', 'POST', {
        name: newFolderName,
        parent: currentFolder ? currentFolder._id : null
      });
      setNewFolderName('');
      setShowFolderModal(false);
      fetchDirectory(currentFolder ? currentFolder._id : null);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleImageUpload = async (e) => {
    e.preventDefault();
    if (!uploadName.trim() || !uploadFile) return;
    setError(null);
    try {
      const formData = new FormData();
      formData.append('name', uploadName);
      formData.append('image', uploadFile);
      if (currentFolder) {
        formData.append('folder', currentFolder._id);
      }

      await apiRequest('/images', 'POST', formData, true);
      setUploadName('');
      setUploadFile(null);
      setShowUploadModal(false);
      fetchDirectory(currentFolder ? currentFolder._id : null);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteFolder = async (e, folderId) => {
    e.stopPropagation(); // Stop navigation trigger
    if (!window.confirm('Are you sure you want to delete this folder and all its contents?')) return;
    setError(null);
    try {
      await apiRequest(`/folders/${folderId}`, 'DELETE');
      fetchDirectory(currentFolder ? currentFolder._id : null);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteImage = async (e, imageId) => {
    e.stopPropagation(); // Stop viewer trigger
    if (!window.confirm('Are you sure you want to delete this image?')) return;
    setError(null);
    try {
      await apiRequest(`/images/${imageId}`, 'DELETE');
      fetchDirectory(currentFolder ? currentFolder._id : null);
    } catch (err) {
      setError(err.message);
    }
  };

  const formatBytes = (bytes, decimals = 2) => {
    if (bytes === 0 || !bytes) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  };

  // Drag and drop handlers
  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (file.type.startsWith('image/')) {
        setUploadFile(file);
        if (!uploadName) {
          setUploadName(file.name.substring(0, file.name.lastIndexOf('.')) || file.name);
        }
      } else {
        alert('Only image files are allowed!');
      }
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setUploadFile(file);
      if (!uploadName) {
        setUploadName(file.name.substring(0, file.name.lastIndexOf('.')) || file.name);
      }
    }
  };

  const triggerImageViewer = (image) => {
    setViewerImage(image);
    setShowViewerModal(true);
  };

  // Auth UI Screen
  if (!token) {
    return (
      <div className="auth-container">
        <div className="auth-card">
          <div className="auth-header">
            <h1>Dobby Drive</h1>
            <p>{authMode === 'login' ? 'Access your cloud images storage' : 'Create an account to get started'}</p>
          </div>

          {error && (
            <div className="error-message">
              <AlertCircle size={16} style={{ marginRight: '8px', verticalAlign: 'middle' }} />
              {error}
            </div>
          )}

          <form onSubmit={handleAuthSubmit}>
            {authMode === 'signup' && (
              <div className="form-group">
                <label htmlFor="username">Username</label>
                <input
                  type="text"
                  id="username"
                  className="form-input"
                  placeholder="johndoe"
                  value={authForm.username}
                  onChange={(e) => setAuthForm({ ...authForm, username: e.target.value })}
                  required
                />
              </div>
            )}
            <div className="form-group">
              <label htmlFor="email">{authMode === 'signup' ? 'Email Address' : 'Email or Username'}</label>
              <input
                type={authMode === 'signup' ? 'email' : 'text'}
                id="email"
                className="form-input"
                placeholder={authMode === 'signup' ? 'john@example.com' : 'Enter email or username'}
                value={authMode === 'signup' ? authForm.email : authForm.email || authForm.username}
                onChange={(e) => {
                  if (authMode === 'signup') {
                    setAuthForm({ ...authForm, email: e.target.value });
                  } else {
                    setAuthForm({ ...authForm, email: e.target.value, username: e.target.value });
                  }
                }}
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="password">Password</label>
              <input
                type="password"
                id="password"
                className="form-input"
                placeholder="••••••••"
                value={authForm.password}
                onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                required
              />
            </div>

            <button type="submit" className="btn">
              {authMode === 'login' ? 'Log In' : 'Sign Up'}
            </button>
          </form>

          <div className="auth-toggle">
            {authMode === 'login' ? (
              <>
                Don't have an account? <span onClick={() => { setAuthMode('signup'); setError(null); }}>Sign Up</span>
              </>
            ) : (
              <>
                Already have an account? <span onClick={() => { setAuthMode('login'); setError(null); }}>Log In</span>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Dashboard UI Screen
  return (
    <div className="dashboard-container">
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="brand">
          <HardDrive className="brand-logo" size={28} />
          <span className="brand-name">Dobby Drive</span>
        </div>

        <ul className="sidebar-menu">
          <li className="sidebar-item active" onClick={() => fetchDirectory(null)}>
            <HardDrive size={18} />
            <span>My Storage</span>
          </li>
        </ul>

        {user && (
          <div className="user-profile">
            <div className="user-info">
              <span className="user-name">{user.username}</span>
              <span className="user-email">{user.email}</span>
            </div>
            <button className="btn-icon-logout" onClick={handleLogout} title="Log Out">
              <LogOut size={18} />
            </button>
          </div>
        )}
      </aside>

      {/* Main Content */}
      <main className="main-content">
        {/* Error notification banner */}
        {error && (
          <div className="error-message" style={{ margin: '0 0 24px 0' }}>
            <AlertCircle size={16} style={{ marginRight: '8px', verticalAlign: 'middle' }} />
            {error}
          </div>
        )}

        {/* Content Header */}
        <header className="content-header">
          {/* Breadcrumbs */}
          <div className="breadcrumbs">
            <span className="breadcrumb-item" onClick={() => fetchDirectory(null)}>My Drive</span>
            {breadcrumbs.map((folder, index) => (
              <React.Fragment key={folder._id}>
                <ChevronRight className="breadcrumb-separator" size={16} />
                <span 
                  className="breadcrumb-item" 
                  onClick={() => fetchDirectory(folder._id)}
                >
                  {folder.name}
                </span>
              </React.Fragment>
            ))}
            {currentFolder && (
              <>
                <ChevronRight className="breadcrumb-separator" size={16} />
                <span className="breadcrumb-current">{currentFolder.name}</span>
              </>
            )}
          </div>

          {/* Action buttons */}
          <div className="action-bar">
            <button className="btn btn-secondary btn-create" onClick={() => setShowFolderModal(true)}>
              <FolderPlus size={18} />
              <span>New Folder</span>
            </button>
            <button className="btn" onClick={() => setShowUploadModal(true)}>
              <Upload size={18} />
              <span>Upload Image</span>
            </button>
          </div>
        </header>

        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '50vh', gap: '12px' }}>
            <Loader className="upload-icon" size={32} style={{ animation: 'spin 1.5s linear infinite' }} />
            <span>Loading files...</span>
          </div>
        ) : (
          <>
            {/* Folders Section */}
            {folders.length > 0 && (
              <div style={{ marginBottom: '40px' }}>
                <h2 className="section-title">
                  <Folder size={18} />
                  <span>Folders</span>
                </h2>
                <div className="items-grid">
                  {folders.map(folder => (
                    <div 
                      key={folder._id} 
                      className="item-card"
                      onClick={() => fetchDirectory(folder._id)}
                    >
                      <button 
                        className="btn-card-delete" 
                        onClick={(e) => handleDeleteFolder(e, folder._id)}
                        title="Delete Folder"
                      >
                        <Trash2 size={14} />
                      </button>
                      <div className="folder-icon-wrapper">
                        <Folder size={44} fill="#FBBF24" />
                      </div>
                      <div className="item-meta">
                        <span className="item-name" title={folder.name}>{folder.name}</span>
                        <div className="item-info-row">
                          <span>Folder</span>
                          <span style={{ fontWeight: '500' }}>{formatBytes(folder.size)}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Images Section */}
            <div>
              <h2 className="section-title">
                <ImageIcon size={18} />
                <span>Images</span>
              </h2>
              {images.length > 0 ? (
                <div className="items-grid">
                  {images.map(img => (
                    <div 
                      key={img._id} 
                      className="item-card"
                      onClick={() => triggerImageViewer(img)}
                    >
                      <button 
                        className="btn-card-delete" 
                        onClick={(e) => handleDeleteImage(e, img._id)}
                        title="Delete Image"
                      >
                        <Trash2 size={14} />
                      </button>
                      <div className="image-preview-wrapper">
                        <img 
                          src={`${API_BASE}/images/${img._id}?token=${token}`} 
                          alt={img.name} 
                          className="image-preview"
                          loading="lazy"
                        />
                      </div>
                      <div className="item-meta">
                        <span className="item-name" title={img.name}>{img.name}</span>
                        <div className="item-info-row">
                          <span>Image</span>
                          <span>{formatBytes(img.size)}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                folders.length === 0 && (
                  <div className="empty-state">
                    <ImageIcon className="empty-state-icon" size={48} />
                    <h3 className="empty-state-title">This folder is empty</h3>
                    <p className="empty-state-desc">Upload images or create nested subfolders to start organizing.</p>
                    <div style={{ display: 'flex', gap: '12px' }}>
                      <button className="btn btn-secondary" onClick={() => setShowFolderModal(true)}>
                        <FolderPlus size={16} />
                        <span>Create Folder</span>
                      </button>
                      <button className="btn" onClick={() => setShowUploadModal(true)}>
                        <Upload size={16} />
                        <span>Upload Image</span>
                      </button>
                    </div>
                  </div>
                )
              )}
            </div>
          </>
        )}
      </main>

      {/* CREATE FOLDER MODAL */}
      {showFolderModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3 className="modal-title">Create New Folder</h3>
              <button className="btn-close" onClick={() => { setShowFolderModal(false); setNewFolderName(''); }}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleCreateFolder}>
              <div className="form-group">
                <label htmlFor="folderName">Folder Name</label>
                <input 
                  type="text" 
                  id="folderName" 
                  className="form-input" 
                  placeholder="Enter folder name..."
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  autoFocus
                  required
                />
              </div>
              <div className="modal-footer">
                <button 
                  type="button" 
                  className="btn modal-btn-cancel" 
                  onClick={() => { setShowFolderModal(false); setNewFolderName(''); }}
                >
                  Cancel
                </button>
                <button type="submit" className="btn modal-btn-submit">
                  Create Folder
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* UPLOAD IMAGE MODAL */}
      {showUploadModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3 className="modal-title">Upload Image</h3>
              <button className="btn-close" onClick={() => { setShowUploadModal(false); setUploadName(''); setUploadFile(null); }}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleImageUpload}>
              <div 
                className={`upload-dropzone ${dragActive ? 'active' : ''}`}
                onDragEnter={handleDrag}
                onDragOver={handleDrag}
                onDragLeave={handleDrag}
                onDrop={handleDrop}
                onClick={() => document.getElementById('imageFileInput').click()}
              >
                <Upload className="upload-icon" size={36} />
                <h4 className="upload-text">Drag & Drop image here</h4>
                <p className="upload-hint">or click to browse from files</p>
                <input 
                  type="file" 
                  id="imageFileInput" 
                  style={{ display: 'none' }}
                  accept="image/*"
                  onChange={handleFileChange}
                />
              </div>

              {uploadFile && (
                <div className="selected-file-preview">
                  <FileImage size={24} className="image-icon-fallback" />
                  <div className="selected-file-name" title={uploadFile.name}>{uploadFile.name}</div>
                  <button 
                    type="button" 
                    className="btn-remove-file"
                    onClick={() => { setUploadFile(null); setUploadName(''); }}
                  >
                    <X size={16} />
                  </button>
                </div>
              )}

              <div className="form-group" style={{ marginTop: '20px' }}>
                <label htmlFor="imageName">Image Display Name</label>
                <input 
                  type="text" 
                  id="imageName" 
                  className="form-input" 
                  placeholder="Enter display name..."
                  value={uploadName}
                  onChange={(e) => setUploadName(e.target.value)}
                  required
                />
              </div>

              <div className="modal-footer">
                <button 
                  type="button" 
                  className="btn modal-btn-cancel" 
                  onClick={() => { setShowUploadModal(false); setUploadName(''); setUploadFile(null); }}
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  className="btn modal-btn-submit"
                  disabled={!uploadFile || !uploadName.trim()}
                  style={{ opacity: (!uploadFile || !uploadName.trim()) ? 0.6 : 1 }}
                >
                  Upload
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* FULLSCREEN IMAGE VIEWER */}
      {showViewerModal && viewerImage && (
        <div className="modal-overlay" onClick={() => setShowViewerModal(false)}>
          <div className="image-viewer-content" onClick={(e) => e.stopPropagation()}>
            <button className="image-viewer-close" onClick={() => setShowViewerModal(false)}>
              <X size={20} />
            </button>
            <img 
              src={`${API_BASE}/images/${viewerImage._id}?token=${token}`} 
              alt={viewerImage.name} 
              className="image-viewer-img" 
            />
            <div className="image-viewer-info">
              {viewerImage.name} ({formatBytes(viewerImage.size)})
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
