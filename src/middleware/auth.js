const jwt = require('jsonwebtoken');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

/**
 * Middleware xác thực JWT token
 * Kiểm tra và decode JWT token từ Authorization header
 */
const authenticate = async (req, res, next) => {
  try {
    // Lấy token từ Authorization header
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'Token không được cung cấp hoặc định dạng không đúng'
      });
    }

    const token = authHeader.substring(7); // Bỏ "Bearer " prefix

    // Verify JWT token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Tìm member trong database để đảm bảo member vẫn tồn tại và active
    const member = await prisma.member.findUnique({
      where: { id: decoded.memberId },
      include: {
        role: {
          select: {
            id: true,
            name: true,
            permissions: true
          }
        }
      },
      select: {
        id: true,
        memberCode: true,
        email: true,
        fullName: true,
        roleId: true,
        role: true,
        status: true,
        totalPoints: true,
        avatarUrl: true
      }
    });

    if (!member) {
      return res.status(401).json({
        success: false,
        message: 'Thành viên không tồn tại'
      });
    }

    if (member.status !== 'ACTIVE') {
      return res.status(401).json({
        success: false,
        message: `Tài khoản đã bị ${member.status === 'SUSPENDED' ? 'tạm khóa' : 'vô hiệu hóa'}`
      });
    }

    // Gắn thông tin member vào request object
    req.user = member;
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        success: false,
        message: 'Token không hợp lệ'
      });
    }

    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Token đã hết hạn'
      });
    }

    console.error('Auth middleware error:', error);
    return res.status(500).json({
      success: false,
      message: 'Lỗi server khi xác thực'
    });
  }
};

/**
 * Middleware phân quyền dựa trên role
 * @param {string[]} allowedRoles - Danh sách các role được phép truy cập
 */
const authorize = allowedRoles => {
  return (req, res, next) => {
    // Kiểm tra xem member có role được phép không
    const memberRoleName = req.user.role?.name;
    if (!allowedRoles.includes(memberRoleName)) {
      return res.status(403).json({
        success: false,
        message: 'Không có quyền truy cập chức năng này'
      });
    }

    next();
  };
};

/**
 * Middleware kiểm tra quyền cụ thể
 * @param {string[]} requiredPermissions - Danh sách permissions cần thiết
 */
const requirePermissions = requiredPermissions => {
  return (req, res, next) => {
    const userPermissions = req.user.role?.permissions || {};

    // Nếu có quyền 'all', cho phép mọi thứ
    if (userPermissions.all === true) {
      return next();
    }

    // Kiểm tra từng permission cần thiết
    const hasPermission = requiredPermissions.some(
      permission => userPermissions[permission] === true
    );

    if (!hasPermission) {
      return res.status(403).json({
        success: false,
        message: 'Không có quyền thực hiện hành động này'
      });
    }

    next();
  };
};

/**
 * Middleware kiểm tra quyền Admin
 */
const requireAdmin = authorize(['ADMIN']);

/**
 * Middleware kiểm tra quyền Admin hoặc Captain
 */
const requireAdminOrCaptain = authorize(['ADMIN', 'CAPTAIN']);

/**
 * Middleware kiểm tra tất cả roles (đã đăng nhập)
 */
const requireAuth = authorize(['ADMIN', 'CAPTAIN', 'MEMBER']);

module.exports = {
  authenticate,
  authorize,
  requirePermissions,
  requireAdmin,
  requireAdminOrCaptain,
  requireAuth
};
