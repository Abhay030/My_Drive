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
  Search,
  Grid,
  List,
  Sun,
  Moon,
  Info,
  Calendar,
  Database,
  Loader
} from 'lucide-react';

const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:5000/api';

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

  // Advanced UI states
  const [theme, setTheme] = useState(localStorage.getItem('theme') || 'dark');
  const [viewMode, setViewMode] = useState(localStorage.getItem('viewMode') || 'grid'); // 'grid' | 'list'
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedItem, setSelectedItem] = useState(null);
  const [dragOverlay, setDragOverlay] = useState(false);
  const [totalStorageUsed, setTotalStorageUsed] = useState(0);

  // Modal state
  const [showFolderModal, setShowFolderModal] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showViewerModal, setShowViewerModal] = useState(false);
  const [viewerImage, setViewerImage] = useState(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null); // { id, name, type }

  // Form states
  const [newFolderName, setNewFolderName] = useState('');
  const [uploadName, setUploadName] = useState('');
  const [uploadFile, setUploadFile] = useState(null);

  // Apply Theme
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
  }, [theme]);

  // Save View Mode
  useEffect(() => {
    localStorage.setItem('viewMode', viewMode);
  }, [viewMode]);

  // Fetch token user info on start
  useEffect(() => {
    if (token) {
      fetchUser();
      fetchDirectory(null);
    }
  }, [token]);

  // Update storage size when folders/images load at root
  useEffect(() => {
    if (!currentFolder && (folders.length > 0 || images.length > 0)) {
      const total = folders.reduce((sum, f) => sum + (f.size || 0), 0) + images.reduce((sum, img) => sum + (img.size || 0), 0);
      setTotalStorageUsed(total);
    }
  }, [folders, images, currentFolder]);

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
    setSelectedItem(null); // Reset selection
    try {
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
    setSelectedItem(null);
  };

  const handleCreateFolder = async (e) => {
    if (e) e.preventDefault();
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
    if (e) e.preventDefault();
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

  const openDeleteModal = (e, id, name, type) => {
    e.stopPropagation();
    setDeleteTarget({ id, name, type });
    setShowDeleteModal(true);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setError(null);
    const { id, type } = deleteTarget;
    try {
      if (type === 'folder') {
        await apiRequest(`/folders/${id}`, 'DELETE');
      } else {
        await apiRequest(`/images/${id}`, 'DELETE');
      }
      
      if (selectedItem && selectedItem._id === id) {
        setSelectedItem(null);
      }
      
      setShowDeleteModal(false);
      setDeleteTarget(null);
      fetchDirectory(currentFolder ? currentFolder._id : null);
    } catch (err) {
      setError(err.message);
      setShowDeleteModal(false);
      setDeleteTarget(null);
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

  // Full Screen Drag & Drop Handlers
  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (token) {
      setDragOverlay(true);
    }
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverlay(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverlay(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (file.type.startsWith('image/')) {
        setUploadFile(file);
        setUploadName(file.name.substring(0, file.name.lastIndexOf('.')) || file.name);
        setShowUploadModal(true); // Open upload modal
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

  const toggleTheme = () => {
    setTheme(prev => prev === 'dark' ? 'light' : 'dark');
  };

  // Live filter folders and images by search query
  const filteredFolders = folders.filter(f => 
    f.name.toLowerCase().includes(searchQuery.toLowerCase())
  );
  
  const filteredImages = images.filter(img => 
    img.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const selectItem = (e, item, type) => {
    e.stopPropagation();
    setSelectedItem({ ...item, itemType: type });
  };

  const deselectItem = () => {
    setSelectedItem(null);
  };

  // Auth Screen UI
  if (!token) {
    return (
      <div className="auth-container" onDragOver={e => e.preventDefault()} onDrop={e => e.preventDefault()}>
        <div className="bg-gradient-mesh"></div>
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

  // Dashboard Screen UI
  const totalLimit = 15 * 1024 * 1024 * 1024; // 15 GB
  const storagePercentage = Math.min(((totalStorageUsed || 0) / totalLimit) * 100, 100);

  return (
    <div 
      className="dashboard-container"
      onDragOver={handleDragOver}
      onClick={deselectItem}
    >
      <div className="bg-gradient-mesh"></div>

      {/* Screen Drag Overlay */}
      {dragOverlay && (
        <div 
          className="fullscreen-drag-overlay"
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <Upload size={64} style={{ marginBottom: '16px' }} />
          <span>Drop images to upload to Dobby Drive</span>
        </div>
      )}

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

        {/* Real-time Storage Space Indicator */}
        <div className="storage-box">
          <div className="storage-title">
            <Database size={13} />
            <span>Storage</span>
          </div>
          <div className="storage-progress-container">
            <div className="storage-progress-bar" style={{ width: `${Math.max(storagePercentage, 2)}%` }}></div>
          </div>
          <div className="storage-desc">
            {formatBytes(totalStorageUsed)} of 15 GB used
          </div>
        </div>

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

      {/* Main Content Pane */}
      <main className={`main-content ${selectedItem ? 'sidebar-open' : ''}`}>
        
        {/* Navigation Bar / Controls */}
        <div className="top-nav">
          {/* Search bar */}
          <div className="search-wrapper">
            <Search className="search-icon" size={16} />
            <input 
              type="text" 
              placeholder="Search in Drive..."
              className="search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button 
                onClick={() => setSearchQuery('')}
                style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="controls-bar">
            {/* Light / Dark Mode Toggle */}
            <button className="btn-control-toggle" onClick={toggleTheme} title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}>
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>

            {/* Layout Toggle (Grid vs List) */}
            <div className="view-toggle">
              <button 
                className={`view-btn ${viewMode === 'grid' ? 'active' : ''}`}
                onClick={() => setViewMode('grid')}
                title="Grid view"
              >
                <Grid size={15} />
              </button>
              <button 
                className={`view-btn ${viewMode === 'list' ? 'active' : ''}`}
                onClick={() => setViewMode('list')}
                title="List view"
              >
                <List size={15} />
              </button>
            </div>
          </div>
        </div>

        {error && (
          <div className="error-message">
            <AlertCircle size={16} style={{ marginRight: '8px', verticalAlign: 'middle' }} />
            {error}
          </div>
        )}

        {/* Directory Navigator Header */}
        <div className="breadcrumbs-bar">
          <div className="breadcrumbs">
            <span className="breadcrumb-item" onClick={() => fetchDirectory(null)}>My Drive</span>
            {breadcrumbs.map((folder) => (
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

          <div className="action-buttons">
            <button className="btn btn-secondary btn-create" onClick={() => setShowFolderModal(true)}>
              <FolderPlus size={16} />
              <span>Create Folder</span>
            </button>
            <button className="btn" onClick={() => setShowUploadModal(true)}>
              <Upload size={16} />
              <span>Upload Image</span>
            </button>
          </div>
        </div>

        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '40vh', gap: '12px' }}>
            <Loader className="upload-icon" size={28} style={{ animation: 'spin 1.2s linear infinite' }} />
            <span style={{ fontSize: '0.95rem', fontWeight: '500' }}>Retrieving storage directories...</span>
          </div>
        ) : (
          <>
            {/* Grid Layout Mode */}
            {viewMode === 'grid' ? (
              <>
                {/* Folders List */}
                {filteredFolders.length > 0 && (
                  <div style={{ marginBottom: '35px' }}>
                    <h3 className="section-title">Folders</h3>
                    <div className="items-grid">
                      {filteredFolders.map(folder => {
                        const isSelected = selectedItem && selectedItem._id === folder._id;
                        return (
                          <div 
                            key={folder._id} 
                            className={`item-card ${isSelected ? 'selected' : ''}`}
                            onClick={(e) => selectItem(e, folder, 'folder')}
                            onDoubleClick={() => fetchDirectory(folder._id)}
                          >
                            <button 
                              className="btn-card-delete" 
                              onClick={(e) => openDeleteModal(e, folder._id, folder.name, 'folder')}
                              title="Delete Folder"
                            >
                              <Trash2 size={13} />
                            </button>
                            <div className="folder-icon-wrapper">
                              <Folder size={40} fill="#FBBF24" />
                            </div>
                            <div className="item-meta">
                              <span className="item-name" title={folder.name}>{folder.name}</span>
                              <div className="item-info-row">
                                <span>Folder</span>
                                <span style={{ fontWeight: '600' }}>{formatBytes(folder.size)}</span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Images List */}
                <div>
                  {filteredImages.length > 0 && <h3 className="section-title">Images</h3>}
                  {filteredImages.length > 0 ? (
                    <div className="items-grid">
                      {filteredImages.map(img => {
                        const isSelected = selectedItem && selectedItem._id === img._id;
                        return (
                          <div 
                            key={img._id} 
                            className={`item-card ${isSelected ? 'selected' : ''}`}
                            onClick={(e) => selectItem(e, img, 'image')}
                            onDoubleClick={() => { setViewerImage(img); setShowViewerModal(true); }}
                          >
                            <button 
                              className="btn-card-delete" 
                              onClick={(e) => openDeleteModal(e, img._id, img.name, 'image')}
                              title="Delete Image"
                            >
                              <Trash2 size={13} />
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
                        );
                      })}
                    </div>
                  ) : (
                    filteredFolders.length === 0 && (
                      <div className="empty-state">
                        <ImageIcon className="empty-state-icon" size={44} />
                        <h4 className="empty-state-title">
                          {searchQuery ? 'No matching files found' : 'This folder is empty'}
                        </h4>
                        <p className="empty-state-desc">
                          {searchQuery 
                            ? 'Try refining your search keyword or check other parent folders.' 
                            : 'Drag files here or use the buttons above to upload images.'}
                        </p>
                        {!searchQuery && (
                          <div style={{ display: 'flex', gap: '12px' }}>
                            <button className="btn btn-secondary" onClick={() => setShowFolderModal(true)}>
                              <FolderPlus size={15} />
                              <span>Create Folder</span>
                            </button>
                            <button className="btn" onClick={() => setShowUploadModal(true)}>
                              <Upload size={15} />
                              <span>Upload Image</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )
                  )}
                </div>
              </>
            ) : (
              /* List Layout Mode */
              <div className="items-list">
                {(filteredFolders.length > 0 || filteredImages.length > 0) ? (
                  <>
                    <div className="list-header">
                      <div className="list-col-name">Name</div>
                      <div className="list-col-type">Type</div>
                      <div className="list-col-size">File Size</div>
                      <div className="list-col-actions">Actions</div>
                    </div>

                    {/* Folders List Row */}
                    {filteredFolders.map(folder => {
                      const isSelected = selectedItem && selectedItem._id === folder._id;
                      return (
                        <div 
                          key={folder._id}
                          className={`item-list-row ${isSelected ? 'selected' : ''}`}
                          onClick={(e) => selectItem(e, folder, 'folder')}
                          onDoubleClick={() => fetchDirectory(folder._id)}
                        >
                          <div className="list-col-name">
                            <Folder className="list-folder-icon" size={20} fill="#FBBF24" />
                            <span className="item-name" title={folder.name}>{folder.name}</span>
                          </div>
                          <div className="list-col-type" style={{ color: 'var(--text-muted)' }}>Folder</div>
                          <div className="list-col-size" style={{ fontWeight: '500' }}>{formatBytes(folder.size)}</div>
                          <div className="list-col-actions">
                            <button 
                              className="btn-card-delete" 
                              style={{ position: 'relative', top: 'auto', right: 'auto', opacity: 1 }}
                              onClick={(e) => openDeleteModal(e, folder._id, folder.name, 'folder')}
                              title="Delete Folder"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      );
                    })}

                    {/* Images List Row */}
                    {filteredImages.map(img => {
                      const isSelected = selectedItem && selectedItem._id === img._id;
                      return (
                        <div 
                          key={img._id}
                          className={`item-list-row ${isSelected ? 'selected' : ''}`}
                          onClick={(e) => selectItem(e, img, 'image')}
                          onDoubleClick={() => { setViewerImage(img); setShowViewerModal(true); }}
                        >
                          <div className="list-col-name">
                            <ImageIcon className="list-image-icon" size={20} />
                            <span className="item-name" title={img.name}>{img.name}</span>
                          </div>
                          <div className="list-col-type" style={{ color: 'var(--text-muted)' }}>Image</div>
                          <div className="list-col-size">{formatBytes(img.size)}</div>
                          <div className="list-col-actions">
                            <button 
                              className="btn-card-delete" 
                              style={{ position: 'relative', top: 'auto', right: 'auto', opacity: 1 }}
                              onClick={(e) => openDeleteModal(e, img._id, img.name, 'image')}
                              title="Delete Image"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </>
                ) : (
                  <div className="empty-state">
                    <ImageIcon className="empty-state-icon" size={44} />
                    <h4 className="empty-state-title">
                      {searchQuery ? 'No matching files found' : 'This folder is empty'}
                    </h4>
                    <p className="empty-state-desc">
                      {searchQuery ? 'Try refining your search keyword.' : 'Upload images or create folders.'}
                    </p>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </main>

      {/* Details sidebar */}
      {selectedItem && (
        <aside className="details-sidebar" onClick={(e) => e.stopPropagation()}>
          <div className="details-header">
            <h3 className="details-title">Details</h3>
            <button className="btn-close" onClick={deselectItem}>
              <X size={18} />
            </button>
          </div>

          <div className="details-preview-box">
            {selectedItem.itemType === 'image' ? (
              <img 
                src={`${API_BASE}/images/${selectedItem._id}?token=${token}`} 
                alt={selectedItem.name} 
                className="details-preview-img"
              />
            ) : (
              <div className="details-preview-fallback">
                <Folder size={48} fill="#FBBF24" color="#FBBF24" />
                <span style={{ fontSize: '0.85rem', fontWeight: '600' }}>Directory Folder</span>
              </div>
            )}
          </div>

          <div className="details-list">
            <div className="details-row">
              <span className="details-label">Name</span>
              <span className="details-val" style={{ fontWeight: '600' }}>{selectedItem.name}</span>
            </div>
            <div className="details-row">
              <span className="details-label">Type</span>
              <span className="details-val">{selectedItem.itemType === 'folder' ? 'Folder' : 'Image file'}</span>
            </div>
            <div className="details-row">
              <span className="details-label">Size</span>
              <span className="details-val">{formatBytes(selectedItem.size)}</span>
            </div>
            <div className="details-row">
              <span className="details-label">Created At</span>
              <span className="details-val" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Calendar size={14} style={{ color: 'var(--text-muted)' }} />
                <span>{selectedItem.createdAt ? new Date(selectedItem.createdAt).toLocaleDateString() : 'N/A'}</span>
              </span>
            </div>
            {selectedItem.itemType === 'image' && (
              <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                <button 
                  className="btn" 
                  onClick={() => { setViewerImage(selectedItem); setShowViewerModal(true); }}
                  style={{ flex: 1, padding: '8px 12px', fontSize: '0.85rem' }}
                >
                  <Eye size={14} />
                  <span>Preview</span>
                </button>
                <a 
                  href={`${API_BASE}/images/${selectedItem._id}?token=${token}`} 
                  download={selectedItem.name}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-secondary"
                  style={{ flex: 1, padding: '8px 12px', fontSize: '0.85rem', textDecoration: 'none', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '6px' }}
                >
                  <Download size={14} />
                  <span>Download</span>
                </a>
              </div>
            )}
          </div>
        </aside>
      )}

      {/* CREATE FOLDER MODAL */}
      {showFolderModal && (
        <div className="modal-overlay" onClick={() => { setShowFolderModal(false); setNewFolderName(''); }}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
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
        <div className="modal-overlay" onClick={() => { setShowUploadModal(false); setUploadName(''); setUploadFile(null); }}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Upload Image</h3>
              <button className="btn-close" onClick={() => { setShowUploadModal(false); setUploadName(''); setUploadFile(null); }}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleImageUpload}>
              <div 
                className="upload-dropzone"
                onClick={() => document.getElementById('imageFileInput').click()}
              >
                <Upload className="upload-icon" size={32} />
                <h4 className="upload-text">Drag & Drop image here</h4>
                <p className="upload-hint">or click to browse files</p>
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
                  <FileImage size={22} className="list-image-icon" />
                  <div className="selected-file-name" title={uploadFile.name}>{uploadFile.name}</div>
                  <button 
                    type="button" 
                    className="btn-remove-file"
                    onClick={() => { setUploadFile(null); setUploadName(''); }}
                  >
                    <X size={15} />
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

      {/* FULLSCREEN IMAGE viewer */}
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

      {/* DELETE CONFIRMATION MODAL */}
      {showDeleteModal && deleteTarget && (
        <div className="modal-overlay" onClick={() => { setShowDeleteModal(false); setDeleteTarget(null); }}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title" style={{ color: 'var(--text-error)' }}>
                Delete {deleteTarget.type === 'folder' ? 'Folder' : 'Image'}?
              </h3>
              <button className="btn-close" onClick={() => { setShowDeleteModal(false); setDeleteTarget(null); }}>
                <X size={20} />
              </button>
            </div>
            <div style={{ fontSize: '0.92rem', color: 'var(--text-main)', margin: '12px 0 20px 0', lineHeight: '1.5' }}>
              Are you sure you want to delete <strong>"{deleteTarget.name}"</strong>? 
              {deleteTarget.type === 'folder' && " All nested folders and images inside it will be permanently deleted."} 
              This action cannot be undone.
            </div>
            <div className="modal-footer">
              <button 
                type="button" 
                className="btn modal-btn-cancel" 
                onClick={() => { setShowDeleteModal(false); setDeleteTarget(null); }}
              >
                Cancel
              </button>
              <button 
                type="button" 
                className="btn btn-danger" 
                onClick={handleConfirmDelete}
                style={{ width: 'auto' }}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
