const express = require('express');
const { z } = require('zod');
const { PrismaClient } = require('@prisma/client');
const { authenticate, requireAdminOrCaptain } = require('../middleware/auth');

const router = express.Router();
const prisma = new PrismaClient();

// Schema validation
const createEventSchema = z.object({
  title: z.string().min(5, 'Tiêu đề phải có ít nhất 5 ký tự'),
  description: z.string().min(10, 'Mô tả phải có ít nhất 10 ký tự'),
  location: z.string().min(5, 'Địa điểm phải có ít nhất 5 ký tự'),
  startDate: z.string().datetime('Ngày bắt đầu không hợp lệ'),
  endDate: z.string().datetime('Ngày kết thúc không hợp lệ'),
  maxParticipants: z.number().int().positive('Số người tham gia phải là số dương').optional(),
  thumbnail: z.string().url('Thumbnail phải là URL hợp lệ').optional(),
  images: z.array(z.string().url('Image phải là URL hợp lệ')).optional()
});

const updateEventSchema = createEventSchema.partial();

/**
 * GET /api/v1/events
 * Lấy danh sách sự kiện (public - tất cả user)
 */
router.get('/', authenticate, async (req, res, next) => {
  try {
    const { page = 1, limit = 10, status, search, startDate, endDate } = req.query;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const take = parseInt(limit);

    // Tạo filter conditions
    const where = {};

    // Filter theo status
    if (
      status &&
      ['DRAFT', 'PUBLISHED', 'ONGOING', 'COMPLETED', 'CANCELLED'].includes(status.toUpperCase())
    ) {
      where.status = status.toUpperCase();
    } else {
      // Member chỉ thấy sự kiện PUBLISHED, ONGOING, COMPLETED
      if (req.user.role === 'MEMBER') {
        where.status = { in: ['PUBLISHED', 'ONGOING', 'COMPLETED'] };
      }
    }

    // Filter theo search text
    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
        { location: { contains: search, mode: 'insensitive' } }
      ];
    }

    // Filter theo thời gian
    if (startDate) {
      where.startDate = { gte: new Date(startDate) };
    }
    if (endDate) {
      where.endDate = { lte: new Date(endDate) };
    }

    const [events, total] = await Promise.all([
      prisma.event.findMany({
        where,
        include: {
          createdBy: {
            select: {
              id: true,
              fullName: true,
              avatar: true
            }
          },
          _count: {
            select: { participants: true }
          }
        },
        skip,
        take,
        orderBy: { createdAt: 'desc' }
      }),
      prisma.event.count({ where })
    ]);

    res.json({
      success: true,
      data: {
        events,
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
 * GET /api/v1/events/:id
 * Lấy chi tiết một sự kiện
 */
router.get('/:id', authenticate, async (req, res, next) => {
  try {
    const { id } = req.params;

    const event = await prisma.event.findUnique({
      where: { id },
      include: {
        createdBy: {
          select: {
            id: true,
            fullName: true,
            avatar: true,
            role: true
          }
        },
        participants: {
          include: {
            user: {
              select: {
                id: true,
                fullName: true,
                avatar: true,
                studentId: true
              }
            }
          },
          orderBy: { joinedAt: 'desc' }
        },
        _count: {
          select: { participants: true }
        }
      }
    });

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy sự kiện'
      });
    }

    // Member chỉ được xem sự kiện PUBLISHED, ONGOING, COMPLETED
    if (
      req.user.role === 'MEMBER' &&
      !['PUBLISHED', 'ONGOING', 'COMPLETED'].includes(event.status)
    ) {
      return res.status(403).json({
        success: false,
        message: 'Không có quyền xem sự kiện này'
      });
    }

    // Kiểm tra user hiện tại đã tham gia chưa
    const isParticipant = event.participants.some(p => p.user.id === req.user.id);

    res.json({
      success: true,
      data: {
        event: {
          ...event,
          isParticipant
        }
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/events
 * Tạo sự kiện mới (chỉ Admin/Captain)
 */
router.post('/', authenticate, requireAdminOrCaptain, async (req, res, next) => {
  try {
    const validatedData = createEventSchema.parse(req.body);

    // Kiểm tra logic ngày tháng
    const startDate = new Date(validatedData.startDate);
    const endDate = new Date(validatedData.endDate);

    if (endDate <= startDate) {
      return res.status(400).json({
        success: false,
        message: 'Ngày kết thúc phải sau ngày bắt đầu'
      });
    }

    const event = await prisma.event.create({
      data: {
        ...validatedData,
        startDate,
        endDate,
        createdById: req.user.id
      },
      include: {
        createdBy: {
          select: {
            id: true,
            fullName: true,
            avatar: true
          }
        },
        _count: {
          select: { participants: true }
        }
      }
    });

    res.status(201).json({
      success: true,
      message: 'Tạo sự kiện thành công',
      data: { event }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/events/:id
 * Cập nhật sự kiện (chỉ Admin hoặc người tạo)
 */
router.put('/:id', authenticate, requireAdminOrCaptain, async (req, res, next) => {
  try {
    const { id } = req.params;
    const validatedData = updateEventSchema.parse(req.body);

    const existingEvent = await prisma.event.findUnique({
      where: { id }
    });

    if (!existingEvent) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy sự kiện'
      });
    }

    // Kiểm tra quyền: Admin hoặc người tạo sự kiện
    if (req.user.role !== 'ADMIN' && existingEvent.createdById !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Không có quyền chỉnh sửa sự kiện này'
      });
    }

    // Validate ngày tháng nếu có cập nhật
    const updateData = { ...validatedData };
    if (validatedData.startDate) {
      updateData.startDate = new Date(validatedData.startDate);
    }
    if (validatedData.endDate) {
      updateData.endDate = new Date(validatedData.endDate);
    }

    // Kiểm tra logic ngày tháng
    const finalStartDate = updateData.startDate || existingEvent.startDate;
    const finalEndDate = updateData.endDate || existingEvent.endDate;

    if (finalEndDate <= finalStartDate) {
      return res.status(400).json({
        success: false,
        message: 'Ngày kết thúc phải sau ngày bắt đầu'
      });
    }

    const updatedEvent = await prisma.event.update({
      where: { id },
      data: updateData,
      include: {
        createdBy: {
          select: {
            id: true,
            fullName: true,
            avatar: true
          }
        },
        _count: {
          select: { participants: true }
        }
      }
    });

    res.json({
      success: true,
      message: 'Cập nhật sự kiện thành công',
      data: { event: updatedEvent }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/v1/events/:id
 * Xóa sự kiện (chỉ Admin hoặc người tạo)
 */
router.delete('/:id', authenticate, requireAdminOrCaptain, async (req, res, next) => {
  try {
    const { id } = req.params;

    const existingEvent = await prisma.event.findUnique({
      where: { id },
      include: { _count: { select: { participants: true } } }
    });

    if (!existingEvent) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy sự kiện'
      });
    }

    // Kiểm tra quyền
    if (req.user.role !== 'ADMIN' && existingEvent.createdById !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Không có quyền xóa sự kiện này'
      });
    }

    // Không cho phép xóa sự kiện đã có người tham gia
    if (existingEvent._count.participants > 0) {
      return res.status(400).json({
        success: false,
        message: 'Không thể xóa sự kiện đã có người tham gia'
      });
    }

    await prisma.event.delete({
      where: { id }
    });

    res.json({
      success: true,
      message: 'Xóa sự kiện thành công'
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/events/:id/join
 * Tham gia sự kiện
 */
router.post('/:id/join', authenticate, async (req, res, next) => {
  try {
    const { id } = req.params;

    const event = await prisma.event.findUnique({
      where: { id },
      include: { _count: { select: { participants: true } } }
    });

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy sự kiện'
      });
    }

    // Chỉ có thể tham gia sự kiện PUBLISHED
    if (event.status !== 'PUBLISHED') {
      return res.status(400).json({
        success: false,
        message: 'Sự kiện không mở đăng ký'
      });
    }

    // Kiểm tra số lượng tối đa
    if (event.maxParticipants && event._count.participants >= event.maxParticipants) {
      return res.status(400).json({
        success: false,
        message: 'Sự kiện đã đầy'
      });
    }

    // Kiểm tra đã tham gia chưa
    const existingParticipant = await prisma.eventParticipant.findUnique({
      where: {
        userId_eventId: {
          userId: req.user.id,
          eventId: id
        }
      }
    });

    if (existingParticipant) {
      return res.status(400).json({
        success: false,
        message: 'Bạn đã tham gia sự kiện này rồi'
      });
    }

    // Tạo record tham gia
    const participant = await prisma.eventParticipant.create({
      data: {
        userId: req.user.id,
        eventId: id
      },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            avatar: true,
            studentId: true
          }
        }
      }
    });

    res.status(201).json({
      success: true,
      message: 'Tham gia sự kiện thành công',
      data: { participant }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/v1/events/:id/leave
 * Rời khỏi sự kiện
 */
router.delete('/:id/leave', authenticate, async (req, res, next) => {
  try {
    const { id } = req.params;

    const event = await prisma.event.findUnique({
      where: { id }
    });

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy sự kiện'
      });
    }

    // Không thể rời khỏi sự kiện đã bắt đầu hoặc kết thúc
    if (['ONGOING', 'COMPLETED'].includes(event.status)) {
      return res.status(400).json({
        success: false,
        message: 'Không thể rời khỏi sự kiện đã bắt đầu'
      });
    }

    const deletedParticipant = await prisma.eventParticipant.deleteMany({
      where: {
        userId: req.user.id,
        eventId: id
      }
    });

    if (deletedParticipant.count === 0) {
      return res.status(400).json({
        success: false,
        message: 'Bạn chưa tham gia sự kiện này'
      });
    }

    res.json({
      success: true,
      message: 'Rời khỏi sự kiện thành công'
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
