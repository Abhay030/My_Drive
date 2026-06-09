const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv').config();

const app = express();

// Middleware
app.use(cors());
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ limit: '15mb', extended: true }));

// DB Config
const db = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/dobby-drive';

// Try to connect to MongoDB
mongoose
  .connect(db, { serverSelectionTimeoutMS: 1000 })
  .then(() => {
    console.log('MongoDB Connected successfully...');
    // Use Real Database Routes
    app.use('/api/auth', require('./routes/auth'));
    app.use('/api/folders', require('./routes/folders'));
    app.use('/api/images', require('./routes/images'));
  })
  .catch(err => {
    console.warn('--------------------------------------------------');
    console.warn('WARNING: MongoDB connection failed:', err.message);
    console.warn('FALLING BACK TO IN-MEMORY MOCK DATABASE MODE...');
    console.warn('This ensures the application runs out-of-the-box.');
    console.warn('Real MongoDB schema operations will run once a database is connected.');
    console.warn('--------------------------------------------------');

    // Use Mock Fallback Router
    const { mockRouter, initMcpUser } = require('./routes/mockRouter');
    app.use('/api', mockRouter);
    initMcpUser();
  });

// Root Endpoint
app.get('/', (req, res) => {
  res.send('API is running...');
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => console.log(`Server started on port ${PORT}`));
