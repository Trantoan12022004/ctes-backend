const express = require('express');
const { z } = require('zod');
const { PrismaClient } = require('@prisma/client');
const { authenticate, requireAdminOrCaptain } = require('../middleware/auth');

const router = express.Router();
const prisma = new PrismaClient();

// Schema validation
const createReportSchema = z.object({
  title: z.string().min(5, 'Tiêu đề phải có ít nhất 5 ký tự'),
  content: z.string().min(10, 'Nội dung phải có ít nhất 10 ký tự'),
  type: z.enum(['EVENT', 'FINANCIAL', 'MEMBER'], {
    errorMap: () => ({ message: 'Loại báo cáo phải là EVENT, FINANCIAL hoặc MEMBER' })
  }),
  data: z.record(z.any()).optional() // JSON data
});

const updateReportSchema = createReportSchema.partial();

/**
 * GET /api/v1/reports
 * Lấy danh sách báo cáo (chỉ Admin/Captain)
 */
router.get('/', authenticate, requireAdminOrCaptain, async (req, res, next) => {
  try {
    const { page = 1, limit = 10, type, search } = req.query;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const take = parseInt(limit);

    // Tạo filter conditions
    const where = {};

    if (type && ['EVENT', 'FINANCIAL', 'MEMBER'].includes(type.toUpperCase())) {
      where.type = type.toUpperCase();
    }

    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { content: { contains: search, mode: 'insensitive' } }
      ];
    }

    const [reports, total] = await Promise.all([
      prisma.report.findMany({
        where,
        include: {
          createdBy: {
            select: {
              id: true,
              fullName: true,
              avatar: true
            }
          }
        },
        skip,
        take,
        orderBy: { createdAt: 'desc' }
      }),
      prisma.report.count({ where })
    ]);

    res.json({
      success: true,
      data: {
        reports,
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
 * GET /api/v1/reports/:id
 * Lấy chi tiết một báo cáo (chỉ Admin/Captain)
 */
router.get('/:id', authenticate, requireAdminOrCaptain, async (req, res, next) => {
  try {
    const { id } = req.params;

    const report = await prisma.report.findUnique({
      where: { id },
      include: {
        createdBy: {
          select: {
            id: true,
            fullName: true,
            avatar: true,
            role: true
          }
        }
      }
    });

    if (!report) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy báo cáo'
      });
    }

    res.json({
      success: true,
      data: { report }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/reports
 * Tạo báo cáo mới (chỉ Admin/Captain)
 */
router.post('/', authenticate, requireAdminOrCaptain, async (req, res, next) => {
  try {
    const validatedData = createReportSchema.parse(req.body);

    const report = await prisma.report.create({
      data: {
        ...validatedData,
        createdById: req.user.id
      },
      include: {
        createdBy: {
          select: {
            id: true,
            fullName: true,
            avatar: true
          }
        }
      }
    });

    res.status(201).json({
      success: true,
      message: 'Tạo báo cáo thành công',
      data: { report }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/reports/:id
 * Cập nhật báo cáo (chỉ Admin hoặc người tạo)
 */
router.put('/:id', authenticate, requireAdminOrCaptain, async (req, res, next) => {
  try {
    const { id } = req.params;
    const validatedData = updateReportSchema.parse(req.body);

    const existingReport = await prisma.report.findUnique({
      where: { id }
    });

    if (!existingReport) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy báo cáo'
      });
    }

    // Kiểm tra quyền: Admin hoặc người tạo báo cáo
    if (req.user.role !== 'ADMIN' && existingReport.createdById !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Không có quyền chỉnh sửa báo cáo này'
      });
    }

    const updatedReport = await prisma.report.update({
      where: { id },
      data: validatedData,
      include: {
        createdBy: {
          select: {
            id: true,
            fullName: true,
            avatar: true
          }
        }
      }
    });

    res.json({
      success: true,
      message: 'Cập nhật báo cáo thành công',
      data: { report: updatedReport }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/v1/reports/:id
 * Xóa báo cáo (chỉ Admin hoặc người tạo)
 */
router.delete('/:id', authenticate, requireAdminOrCaptain, async (req, res, next) => {
  try {
    const { id } = req.params;

    const existingReport = await prisma.report.findUnique({
      where: { id }
    });

    if (!existingReport) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy báo cáo'
      });
    }

    // Kiểm tra quyền
    if (req.user.role !== 'ADMIN' && existingReport.createdById !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Không có quyền xóa báo cáo này'
      });
    }

    await prisma.report.delete({
      where: { id }
    });

    res.json({
      success: true,
      message: 'Xóa báo cáo thành công'
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/reports/generate/events
 * Tạo báo cáo thống kê sự kiện tự động (chỉ Admin/Captain)
 */
router.get('/generate/events', authenticate, requireAdminOrCaptain, async (req, res, next) => {
  try {
    const { startDate, endDate } = req.query;

    // Tạo filter theo thời gian nếu có
    const dateFilter = {};
    if (startDate) {
      dateFilter.startDate = { gte: new Date(startDate) };
    }
    if (endDate) {
      dateFilter.endDate = { lte: new Date(endDate) };
    }

    // Thống kê sự kiện
    const [totalEvents, eventsByStatus, eventsWithParticipants, topEvents] = await Promise.all([
      prisma.event.count({ where: dateFilter }),
      prisma.event.groupBy({
        by: ['status'],
        where: dateFilter,
        _count: { status: true }
      }),
      prisma.event.findMany({
        where: {
          ...dateFilter,
          participants: { some: {} }
        },
        select: {
          id: true,
          title: true,
          _count: { select: { participants: true } }
        }
      }),
      prisma.event.findMany({
        where: dateFilter,
        select: {
          id: true,
          title: true,
          startDate: true,
          _count: { select: { participants: true } }
        },
        orderBy: { participants: { _count: 'desc' } },
        take: 5
      })
    ]);

    // Tổng số người tham gia
    const totalParticipants = eventsWithParticipants.reduce(
      (sum, event) => sum + event._count.participants,
      0
    );

    // Format dữ liệu status
    const statusStats = eventsByStatus.reduce((acc, item) => {
      acc[item.status.toLowerCase()] = item._count.status;
      return acc;
    }, {});

    const reportData = {
      period: {
        startDate: startDate || 'Không giới hạn',
        endDate: endDate || 'Không giới hạn'
      },
      summary: {
        totalEvents,
        totalParticipants,
        averageParticipantsPerEvent:
          totalEvents > 0 ? Math.round(totalParticipants / totalEvents) : 0
      },
      statusBreakdown: statusStats,
      topEvents: topEvents.map(event => ({
        title: event.title,
        participantCount: event._count.participants,
        date: event.startDate
      }))
    };

    res.json({
      success: true,
      data: { reportData }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/reports/generate/members
 * Tạo báo cáo thống kê thành viên tự động (chỉ Admin/Captain)
 */
router.get('/generate/members', authenticate, requireAdminOrCaptain, async (req, res, next) => {
  try {
    const [totalMembers, membersByRole, activeMembersCount, memberParticipation] =
      await Promise.all([
        prisma.user.count(),
        prisma.user.groupBy({
          by: ['role'],
          _count: { role: true }
        }),
        prisma.user.count({ where: { isActive: true } }),
        prisma.user.findMany({
          select: {
            id: true,
            fullName: true,
            role: true,
            _count: {
              select: {
                eventParticipants: true,
                createdEvents: true
              }
            }
          },
          orderBy: {
            eventParticipants: { _count: 'desc' }
          },
          take: 10
        })
      ]);

    const roleStats = membersByRole.reduce((acc, item) => {
      acc[item.role.toLowerCase()] = item._count.role;
      return acc;
    }, {});

    const reportData = {
      summary: {
        totalMembers,
        activeMembers: activeMembersCount,
        inactiveMembers: totalMembers - activeMembersCount
      },
      roleBreakdown: roleStats,
      topParticipants: memberParticipation.map(member => ({
        name: member.fullName,
        role: member.role,
        eventsParticipated: member._count.eventParticipants,
        eventsCreated: member._count.createdEvents
      }))
    };

    res.json({
      success: true,
      data: { reportData }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/reports/generate/financial
 * Tạo báo cáo thống kê tài chính từ shop (chỉ Admin/Captain)
 */
router.get('/generate/financial', authenticate, requireAdminOrCaptain, async (req, res, next) => {
  try {
    const { startDate, endDate } = req.query;

    // Tạo filter theo thời gian nếu có
    const dateFilter = {};
    if (startDate || endDate) {
      dateFilter.createdAt = {};
      if (startDate) dateFilter.createdAt.gte = new Date(startDate);
      if (endDate) dateFilter.createdAt.lte = new Date(endDate);
    }

    const [totalOrders, completedOrders, totalRevenue, ordersByStatus, topSellingItems] =
      await Promise.all([
        prisma.shopOrder.count({ where: dateFilter }),
        prisma.shopOrder.count({
          where: {
            ...dateFilter,
            status: 'COMPLETED'
          }
        }),
        prisma.shopOrder.aggregate({
          where: {
            ...dateFilter,
            status: 'COMPLETED'
          },
          _sum: { totalAmount: true }
        }),
        prisma.shopOrder.groupBy({
          by: ['status'],
          where: dateFilter,
          _count: { status: true },
          _sum: { totalAmount: true }
        }),
        prisma.shopOrderItem.groupBy({
          by: ['itemId'],
          _sum: { quantity: true, price: true },
          _count: { itemId: true },
          orderBy: { _sum: { quantity: 'desc' } },
          take: 5
        })
      ]);

    // Lấy thông tin chi tiết top selling items
    const itemIds = topSellingItems.map(item => item.itemId);
    const itemDetails = await prisma.shopItem.findMany({
      where: { id: { in: itemIds } },
      select: { id: true, name: true }
    });

    const topSellingWithDetails = topSellingItems.map(item => {
      const detail = itemDetails.find(d => d.id === item.itemId);
      return {
        name: detail?.name || 'Unknown',
        quantitySold: item._sum.quantity,
        revenue: item._sum.price || 0,
        orderCount: item._count.itemId
      };
    });

    const reportData = {
      period: {
        startDate: startDate || 'Không giới hạn',
        endDate: endDate || 'Không giới hạn'
      },
      summary: {
        totalOrders,
        completedOrders,
        pendingOrders: totalOrders - completedOrders,
        totalRevenue: totalRevenue._sum.totalAmount || 0
      },
      ordersByStatus: ordersByStatus.reduce((acc, item) => {
        acc[item.status.toLowerCase()] = {
          count: item._count.status,
          revenue: item._sum.totalAmount || 0
        };
        return acc;
      }, {}),
      topSellingItems: topSellingWithDetails
    };

    res.json({
      success: true,
      data: { reportData }
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
