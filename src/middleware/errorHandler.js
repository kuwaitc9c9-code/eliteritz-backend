// معالج أخطاء موحّد لكل المسارات — استدعِ next(err) من أي route عند الخطأ
// بدل try/catch متكرر، وسيتم تنسيق الرد هنا في مكان واحد فقط.
function notFoundHandler(req, res) {
  res.status(404).json({ error: "لم يتم العثور على هذا المسار", path: req.originalUrl });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const status = err.status || 500;
  if (status >= 500) {
    // eslint-disable-next-line no-console
    console.error("[error]", err);
  }
  res.status(status).json({
    error: err.message || "حدث خطأ غير متوقع في الخادم",
    ...(err.details ? { details: err.details } : {}),
  });
}

module.exports = { notFoundHandler, errorHandler };
