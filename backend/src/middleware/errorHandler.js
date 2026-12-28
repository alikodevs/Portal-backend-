/**
 * Global API Error Handling Middleware
 */
export function errorHandler(err, req, res, _next) {
  console.error(`[Error] ${req.method} ${req.url}:`, err);

  let status = err.status || err.statusCode || 500;
  let message = err.message || 'Internal Server Error';

  if (err.name === 'MulterError') {
    status = 400;
    if (err.code === 'LIMIT_FILE_SIZE') {
      message = 'Uploaded file exceeds the maximum 25 MB limit.';
    } else if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      message = 'Unexpected upload field name. Expected multipart field "file".';
    }
  }

  res.status(status).json({
    success: false,
    message,
    error: {
      message,
      status,
      details: err.errors ? err.errors.map((e) => e.message) : undefined,
      stack: process.env.NODE_ENV === 'development' ? err.stack : undefined,
    },
  });
}

export default errorHandler;
