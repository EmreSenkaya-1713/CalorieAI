function notFoundHandler(req, res) {
  res.status(404).json({ error: `Endpoint bulunamadı: ${req.method} ${req.originalUrl}` });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, _req, res, _next) {
  if (err && err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: 'Dosya boyutu maksimum sınırı aşıyor (5 MB).' });
  }
  if (err && err.name === 'ZodError') {
    return res.status(400).json({
      error: 'Doğrulama hatası.',
      details: err.errors.map((e) => ({ field: e.path.join('.'), message: e.message })),
    });
  }
  const status = err.status || 500;
  const message = status >= 500 ? 'Sunucu hatası oluştu.' : err.message;
  if (process.env.NODE_ENV !== 'test' && status >= 500) {
    console.error('[API Error]', err);
  }
  return res.status(status).json({ error: message });
}

module.exports = { notFoundHandler, errorHandler };
