const express = require('express');
const { z } = require('zod');
const { PrismaClient } = require('@prisma/client');
const { authenticate, requireAdminOrCaptain } = require('../middleware/auth');

const router = express.Router();
const prisma = new PrismaClient();

// Schema validation
const createShopItemSchema = z.object({
  name: z.string().min(2, 'Tên sản phẩm phải có ít nhất 2 ký tự'),
  description: z.string().optional(),
  price: z.number().positive('Giá phải là số dương'),
  stock: z.number().int().min(0, 'Số lượng tồn kho phải >= 0'),
  images: z.array(z.string().url('Ảnh phải là URL hợp lệ')).optional()
});

const updateShopItemSchema = createShopItemSchema.partial();

const createOrderSchema = z.object({
  items: z
    .array(
      z.object({
        itemId: z.string().cuid('ID sản phẩm không hợp lệ'),
        quantity: z.number().int().positive('Số lượng phải là số dương')
      })
    )
    .min(1, 'Đơn hàng phải có ít nhất 1 sản phẩm'),
  customerInfo: z.object({
    name: z.string().min(2, 'Tên khách hàng phải có ít nhất 2 ký tự'),
    phone: z.string().min(10, 'Số điện thoại không hợp lệ'),
    address: z.string().min(10, 'Địa chỉ phải có ít nhất 10 ký tự')
  })
});

/**
 * GET /api/v1/shops/items
 * Lấy danh sách sản phẩm (public)
 */
router.get('/items', authenticate, async (req, res, next) => {
  try {
    const { page = 1, limit = 10, search, isActive } = req.query;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const take = parseInt(limit);

    // Tạo filter conditions
    const where = {};

    // Member chỉ thấy sản phẩm active
    if (req.user.role === 'MEMBER') {
      where.isActive = true;
    } else if (isActive !== undefined) {
      where.isActive = isActive === 'true';
    }

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } }
      ];
    }

    const [items, total] = await Promise.all([
      prisma.shopItem.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' }
      }),
      prisma.shopItem.count({ where })
    ]);

    res.json({
      success: true,
      data: {
        items,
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
 * GET /api/v1/shops/items/:id
 * Lấy chi tiết một sản phẩm
 */
router.get('/items/:id', authenticate, async (req, res, next) => {
  try {
    const { id } = req.params;

    const item = await prisma.shopItem.findUnique({
      where: { id }
    });

    if (!item) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy sản phẩm'
      });
    }

    // Member chỉ thấy sản phẩm active
    if (req.user.role === 'MEMBER' && !item.isActive) {
      return res.status(404).json({
        success: false,
        message: 'Sản phẩm không tồn tại'
      });
    }

    res.json({
      success: true,
      data: { item }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/shops/items
 * Tạo sản phẩm mới (chỉ Admin/Captain)
 */
router.post('/items', authenticate, requireAdminOrCaptain, async (req, res, next) => {
  try {
    const validatedData = createShopItemSchema.parse(req.body);

    const item = await prisma.shopItem.create({
      data: validatedData
    });

    res.status(201).json({
      success: true,
      message: 'Tạo sản phẩm thành công',
      data: { item }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/shops/items/:id
 * Cập nhật sản phẩm (chỉ Admin/Captain)
 */
router.put('/items/:id', authenticate, requireAdminOrCaptain, async (req, res, next) => {
  try {
    const { id } = req.params;
    const validatedData = updateShopItemSchema.parse(req.body);

    const updatedItem = await prisma.shopItem.update({
      where: { id },
      data: validatedData
    });

    res.json({
      success: true,
      message: 'Cập nhật sản phẩm thành công',
      data: { item: updatedItem }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/v1/shops/items/:id
 * Xóa sản phẩm (chỉ Admin/Captain)
 */
router.delete('/items/:id', authenticate, requireAdminOrCaptain, async (req, res, next) => {
  try {
    const { id } = req.params;

    // Kiểm tra sản phẩm có trong đơn hàng nào không
    const orderItemsCount = await prisma.shopOrderItem.count({
      where: { itemId: id }
    });

    if (orderItemsCount > 0) {
      return res.status(400).json({
        success: false,
        message: 'Không thể xóa sản phẩm đã có trong đơn hàng'
      });
    }

    await prisma.shopItem.delete({
      where: { id }
    });

    res.json({
      success: true,
      message: 'Xóa sản phẩm thành công'
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/shops/orders
 * Lấy danh sách đơn hàng
 */
router.get('/orders', authenticate, async (req, res, next) => {
  try {
    const { page = 1, limit = 10, status } = req.query;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const take = parseInt(limit);

    const where = {};

    // Member chỉ thấy đơn hàng của mình
    if (req.user.role === 'MEMBER') {
      where.userId = req.user.id;
    }

    if (status && ['PENDING', 'COMPLETED', 'CANCELLED'].includes(status.toUpperCase())) {
      where.status = status.toUpperCase();
    }

    const [orders, total] = await Promise.all([
      prisma.shopOrder.findMany({
        where,
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              email: true
            }
          },
          items: {
            include: {
              item: {
                select: {
                  id: true,
                  name: true,
                  images: true
                }
              }
            }
          }
        },
        skip,
        take,
        orderBy: { createdAt: 'desc' }
      }),
      prisma.shopOrder.count({ where })
    ]);

    res.json({
      success: true,
      data: {
        orders,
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
 * GET /api/v1/shops/orders/:id
 * Lấy chi tiết một đơn hàng
 */
router.get('/orders/:id', authenticate, async (req, res, next) => {
  try {
    const { id } = req.params;

    const order = await prisma.shopOrder.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            studentId: true
          }
        },
        items: {
          include: {
            item: true
          }
        }
      }
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy đơn hàng'
      });
    }

    // Member chỉ xem được đơn hàng của mình
    if (req.user.role === 'MEMBER' && order.userId !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Không có quyền xem đơn hàng này'
      });
    }

    res.json({
      success: true,
      data: { order }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/shops/orders
 * Tạo đơn hàng mới
 */
router.post('/orders', authenticate, async (req, res, next) => {
  try {
    const validatedData = createOrderSchema.parse(req.body);

    // Lấy thông tin sản phẩm và kiểm tra tồn kho
    const itemIds = validatedData.items.map(item => item.itemId);
    const items = await prisma.shopItem.findMany({
      where: {
        id: { in: itemIds },
        isActive: true
      }
    });

    if (items.length !== itemIds.length) {
      return res.status(400).json({
        success: false,
        message: 'Một số sản phẩm không tồn tại hoặc đã bị vô hiệu hóa'
      });
    }

    // Kiểm tra tồn kho và tính tổng tiền
    let totalAmount = 0;
    const orderItemsData = [];

    for (const orderItem of validatedData.items) {
      const item = items.find(i => i.id === orderItem.itemId);

      if (item.stock < orderItem.quantity) {
        return res.status(400).json({
          success: false,
          message: `Sản phẩm "${item.name}" không đủ số lượng. Tồn kho: ${item.stock}`
        });
      }

      const itemTotal = item.price * orderItem.quantity;
      totalAmount += itemTotal;

      orderItemsData.push({
        itemId: orderItem.itemId,
        quantity: orderItem.quantity,
        price: item.price
      });
    }

    // Tạo đơn hàng trong transaction
    const result = await prisma.$transaction(async tx => {
      // Tạo đơn hàng
      const order = await tx.shopOrder.create({
        data: {
          userId: req.user.id,
          totalAmount,
          customerInfo: validatedData.customerInfo
        }
      });

      // Tạo chi tiết đơn hàng và cập nhật tồn kho
      for (let i = 0; i < orderItemsData.length; i++) {
        const orderItemData = orderItemsData[i];
        const orderItem = validatedData.items[i];

        // Tạo order item
        await tx.shopOrderItem.create({
          data: {
            orderId: order.id,
            ...orderItemData
          }
        });

        // Giảm tồn kho
        await tx.shopItem.update({
          where: { id: orderItemData.itemId },
          data: {
            stock: {
              decrement: orderItem.quantity
            }
          }
        });
      }

      return order;
    });

    // Lấy đơn hàng với đầy đủ thông tin
    const fullOrder = await prisma.shopOrder.findUnique({
      where: { id: result.id },
      include: {
        items: {
          include: {
            item: true
          }
        }
      }
    });

    res.status(201).json({
      success: true,
      message: 'Đặt hàng thành công',
      data: { order: fullOrder }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/shops/orders/:id/status
 * Cập nhật trạng thái đơn hàng (chỉ Admin/Captain)
 */
router.put('/orders/:id/status', authenticate, requireAdminOrCaptain, async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!['PENDING', 'COMPLETED', 'CANCELLED'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Trạng thái không hợp lệ'
      });
    }

    const updatedOrder = await prisma.shopOrder.update({
      where: { id },
      data: { status },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true
          }
        },
        items: {
          include: {
            item: true
          }
        }
      }
    });

    res.json({
      success: true,
      message: 'Cập nhật trạng thái đơn hàng thành công',
      data: { order: updatedOrder }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/shops/stats/overview
 * Thống kê tổng quan shop (chỉ Admin/Captain)
 */
router.get('/stats/overview', authenticate, requireAdminOrCaptain, async (req, res, next) => {
  try {
    const [totalItems, activeItems, totalOrders, completedOrders, totalRevenue] = await Promise.all(
      [
        prisma.shopItem.count(),
        prisma.shopItem.count({ where: { isActive: true } }),
        prisma.shopOrder.count(),
        prisma.shopOrder.count({ where: { status: 'COMPLETED' } }),
        prisma.shopOrder.aggregate({
          where: { status: 'COMPLETED' },
          _sum: { totalAmount: true }
        })
      ]
    );

    res.json({
      success: true,
      data: {
        totalItems,
        activeItems,
        inactiveItems: totalItems - activeItems,
        totalOrders,
        completedOrders,
        pendingOrders: totalOrders - completedOrders,
        totalRevenue: totalRevenue._sum.totalAmount || 0
      }
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
