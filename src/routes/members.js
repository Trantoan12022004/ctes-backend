const express = require('express');
const { z } = require('zod');
const { PrismaClient } = require('@prisma/client');
const { authenticate, requireAdmin, requireAdminOrCaptain } = require('../middleware/auth');

const router = express.Router();
const prisma = new PrismaClient();

// Schema validation
const updateMemberSchema = z.object({
  fullName: z.string().min(2, 'Họ tên phải có ít nhất 2 ký tự').optional(),
  phone: z.string().optional(),
  bio: z.string().optional(),
  avatar: z.string().url('Avatar phải là URL hợp lệ').optional()
});

const updateRoleSchema = z.object({
  role: z.enum(['ADMIN', 'CAPTAIN', 'MEMBER'], {
    errorMap: () => ({ message: 'Role phải là ADMIN, CAPTAIN hoặc MEMBER' })
  })
});

/**
 * GET /api/v1/members
 * Lấy danh sách tất cả thành viên (chỉ Admin/Captain)
 */
router.get('/', authenticate, requireAdminOrCaptain, async (req, res, next) => {
  try {
    const { page = 1, limit = 10, role, search } = req.query;
    
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const take = parseInt(limit);

    // Tạo filter conditions
    const where = {};
    
    if (role && ['ADMIN', 'CAPTAIN', 'MEMBER'].includes(role.toUpperCase())) {
      where.role = role.toUpperCase();
    }
    
    if (search) {
      where.OR = [
        { fullName: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { studentId: { contains: search, mode: 'insensitive' } }
      ];
    }

    // Lấy danh sách members và tổng số
    const [members, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: {
          id: true,
          email: true,
          fullName: true,
          studentId: true,
          phone: true,
          avatar: true,
          role: true,
          isActive: true,
          createdAt: true,
          _count: {
            select: {
              eventParticipants: true,
              createdEvents: true
            }
          }
        },
        skip,
        take,
        orderBy: { createdAt: 'desc' }
      }),
      prisma.user.count({ where })
    ]);

    res.json({
      success: true,
      data: {
        members,
        pagination: {
          current: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / parseInt(limit))
        }
      }
    });

  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/members/:id
 * Lấy thông tin chi tiết một thành viên
 */
router.get('/:id', authenticate, async (req, res, next) => {
  try {
    const { id } = req.params;

    // Kiểm tra quyền: chỉ Admin/Captain hoặc chính user đó mới xem được
    if (req.user.role === 'MEMBER' && req.user.id !== id) {
      return res.status(403).json({
        success: false,
        message: 'Không có quyền xem thông tin thành viên khác'
      });
    }

    const member = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        fullName: true,
        studentId: true,
        phone: true,
        avatar: true,
        bio: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        eventParticipants: {
          include: {
            event: {
              select: {
                id: true,
                title: true,
                startDate: true,
                endDate: true,
                status: true
              }
            }
          },
          orderBy: { joinedAt: 'desc' }
        },
        createdEvents: {
          select: {
            id: true,
            title: true,
            startDate: true,
            endDate: true,
            status: true,
            _count: {
              select: { participants: true }
            }
          },
          orderBy: { createdAt: 'desc' }
        }
      }
    });

    if (!member) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy thành viên'
      });
    }

    res.json({
      success: true,
      data: { member }
    });

  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/members/:id
 * Cập nhật thông tin thành viên
 */
router.put('/:id', authenticate, async (req, res, next) => {
  try {
    const { id } = req.params;

    // Kiểm tra quyền: chỉ Admin/Captain hoặc chính user đó mới cập nhật được
    if (req.user.role === 'MEMBER' && req.user.id !== id) {
      return res.status(403).json({
        success: false,
        message: 'Không có quyền cập nhật thông tin thành viên khác'
      });
    }

    // Validate dữ liệu
    const validatedData = updateMemberSchema.parse(req.body);

    // Kiểm tra member tồn tại
    const existingMember = await prisma.user.findUnique({
      where: { id }
    });

    if (!existingMember) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy thành viên'
      });
    }

    // Cập nhật thông tin
    const updatedMember = await prisma.user.update({
      where: { id },
      data: validatedData,
      select: {
        id: true,
        email: true,
        fullName: true,
        studentId: true,
        phone: true,
        avatar: true,
        bio: true,
        role: true,
        updatedAt: true
      }
    });

    res.json({
      success: true,
      message: 'Cập nhật thông tin thành công',
      data: { member: updatedMember }
    });

  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/members/:id/role
 * Cập nhật role của thành viên (chỉ Admin)
 */
router.put('/:id/role', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const { id } = req.params;
    const validatedData = updateRoleSchema.parse(req.body);

    // Kiểm tra không thể tự thay đổi role của chính mình
    if (req.user.id === id) {
      return res.status(400).json({
        success: false,
        message: 'Không thể thay đổi role của chính mình'
      });
    }

    const updatedMember = await prisma.user.update({
      where: { id },
      data: { role: validatedData.role },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        updatedAt: true
      }
    });

    res.json({
      success: true,
      message: 'Cập nhật quyền thành công',
      data: { member: updatedMember }
    });

  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/members/:id/status
 * Kích hoạt/vô hiệu hóa tài khoản (chỉ Admin)
 */
router.put('/:id/status', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const { id } = req.params;
    const { isActive } = req.body;

    if (typeof isActive !== 'boolean') {
      return res.status(400).json({
        success: false,
        message: 'isActive phải là boolean'
      });
    }

    // Kiểm tra không thể vô hiệu hóa chính mình
    if (req.user.id === id) {
      return res.status(400).json({
        success: false,
        message: 'Không thể thay đổi trạng thái của chính mình'
      });
    }

    const updatedMember = await prisma.user.update({
      where: { id },
      data: { isActive },
      select: {
        id: true,
        email: true,
        fullName: true,
        isActive: true,
        updatedAt: true
      }
    });

    res.json({
      success: true,
      message: `${isActive ? 'Kích hoạt' : 'Vô hiệu hóa'} tài khoản thành công`,
      data: { member: updatedMember }
    });

  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/members/stats/overview
 * Thống kê tổng quan thành viên (chỉ Admin/Captain)
 */
router.get('/stats/overview', authenticate, requireAdminOrCaptain, async (req, res, next) => {
  try {
    const [totalMembers, activeMembers, membersByRole] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { isActive: true } }),
      prisma.user.groupBy({
        by: ['role'],
        _count: { role: true }
      })
    ]);

    const roleStats = membersByRole.reduce((acc, item) => {
      acc[item.role.toLowerCase()] = item._count.role;
      return acc;
    }, {});

    res.json({
      success: true,
      data: {
        totalMembers,
        activeMembers,
        inactiveMembers: totalMembers - activeMembers,
        roleStats
      }
    });

  } catch (error) {
    next(error);
  }
});

module.exports = router;