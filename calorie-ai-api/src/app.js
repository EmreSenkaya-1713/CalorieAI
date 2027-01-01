const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const path = require('path');
const fs = require('fs');
const config = require('./config/env');
const { uploadPath } = require('./middleware/upload');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const foodRoutes = require('./routes/foodRoutes');
const aiRoutes = require('./routes/aiRoutes');
const mealRoutes = require('./routes/mealRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const trackerRoutes = require('./routes/trackerRoutes');

const app = express();

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: config.clientOrigin === '*' ? true : config.clientOrigin.split(',') }));
app.use(express.json({ limit: '2mb' }));
if (config.nodeEnv !== 'test') {
  app.use(morgan('dev'));
}

app.use(
  '/api/',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
  })
);

app.use('/uploads', express.static(uploadPath));

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'calorie-ai-api',
    aiProvider: config.ai.provider,
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/foods', foodRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/meals', mealRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api', trackerRoutes);

// Serve the exported Expo web app alongside the API when it has been built.
const webRoot = path.join(__dirname, '..', 'public');
const webIndex = path.join(webRoot, 'index.html');
app.use(express.static(webRoot));
app.get('*', (req, res, next) => {
  if (req.path === '/api' || req.path.startsWith('/api/') ||
      req.path === '/uploads' || req.path.startsWith('/uploads/')) return next();
  if (fs.existsSync(webIndex) && req.accepts('html')) return res.sendFile(webIndex);
  if (req.path === '/' && !fs.existsSync(webIndex)) {
    return res.status(503).json({ error: 'Web arayüzü henüz oluşturulmadı. Mobil projede npm run build:web çalıştırın.' });
  }
  return next();
});

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
