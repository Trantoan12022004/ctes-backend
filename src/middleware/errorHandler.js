/**
 * Middleware xử lý lỗi tập trung cho toàn bộ ứng dụng
 * Bắt và xử lý tất cả các lỗi từ các route handlers
 */
const errorHandler = (err, req, res, _next) => {
  let error = { ...err };
  error.message = err.message;

  // Log lỗi ra console để debug
  console.error('❌ Error:', err);

  // Lỗi Prisma - Constraint violation
  if (err.code === 'P2002') {
    const message = 'Dữ liệu đã tồn tại (trùng lặp)';
    error = { message, statusCode: 400 };
  }

  // Lỗi Prisma - Record not found
  if (err.code === 'P2025') {
    const message = 'Không tìm thấy dữ liệu';
    error = { message, statusCode: 404 };
  }

  // Lỗi Prisma - Foreign key constraint
  if (err.code === 'P2003') {
    const message = 'Dữ liệu liên quan không tồn tại';
    error = { message, statusCode: 400 };
  }

  // Lỗi validation từ Zod
  if (err.name === 'ZodError') {
    const message = err.errors.map(e => `${e.path.join('.')}: ${e.message}`).join(', ');
    error = { message: `Dữ liệu không hợp lệ - ${message}`, statusCode: 400 };
  }

  // Lỗi JWT
  if (err.name === 'JsonWebTokenError') {
    const message = 'Token không hợp lệ';
    error = { message, statusCode: 401 };
  }

  if (err.name === 'TokenExpiredError') {
    const message = 'Token đã hết hạn';
    error = { message, statusCode: 401 };
  }

  // Lỗi cast (MongoDB ObjectId không hợp lệ - nếu dùng MongoDB)
  if (err.name === 'CastError') {
    const message = 'ID không hợp lệ';
    error = { message, statusCode: 400 };
  }

  // Trả về response lỗi
  res.status(error.statusCode || 500).json({
    success: false,
    message: error.message || 'Lỗi server không xác định',
    ...(process.env.NODE_ENV === 'development' && {
      stack: err.stack,
      originalError: err
    })
  });
};

module.exports = errorHandler;
