const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const { PrismaClient } = require('@prisma/client');
const { authenticate } = require('../middleware/auth');

const router = express.Router();
const prisma = new PrismaClient();

// Schema validation với Zod
const registerSchema = z.object({
  email: z.string().email('Email không hợp lệ'),
  password: z.string().min(6, 'Mật khẩu phải có ít nhất 6 ký tự'),
  fullName: z.string().min(2, 'Họ tên phải có ít nhất 2 ký tự'),
  memberCode: z.string().min(3, 'Mã thành viên phải có ít nhất 3 ký tự').optional(),
  phone: z.string().optional(),
  dateOfBirth: z.string().optional(),
  address: z.string().optional(),
  skills: z.string().optional(),
  activityGroup: z.string().optional(),
  bio: z.string().optional()
});

const loginSchema = z.object({
  email: z.string().email('Email không hợp lệ'),
  password: z.string().min(1, 'Mật khẩu không được để trống')
});

/**
 * POST /api/v1/auth/register
 * Đăng ký tài khoản mới
 */
router.post('/register', async (req, res, next) => {
  try {
    // Validate dữ liệu đầu vào
    const validatedData = registerSchema.parse(req.body);

    // Kiểm tra email đã tồn tại chưa
    const existingMember = await prisma.member.findUnique({
      where: { email: validatedData.email }
    });

    if (existingMember) {
      return res.status(400).json({
        success: false,
        message: 'Email đã được sử dụng'
      });
    }

    // Tạo memberCode tự động nếu không được cung cấp
    let memberCode = validatedData.memberCode;
    if (!memberCode) {
      const memberCount = await prisma.member.count();
      memberCode = `MEM${String(memberCount + 1).padStart(3, '0')}`;
    }

    // Kiểm tra memberCode đã tồn tại chưa
    const existingMemberCode = await prisma.member.findUnique({
      where: { memberCode }
    });

    if (existingMemberCode) {
      return res.status(400).json({
        success: false,
        message: 'Mã thành viên đã được sử dụng'
      });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(validatedData.password, 10);

    // Lấy role Member mặc định
    const memberRole = await prisma.role.findFirst({
      where: { name: 'Member' }
    });

    // Tạo member mới
    const member = await prisma.member.create({
      data: {
        memberCode,
        fullName: validatedData.fullName,
        email: validatedData.email,
        password: hashedPassword,
        phone: validatedData.phone,
        dateOfBirth: validatedData.dateOfBirth ? new Date(validatedData.dateOfBirth) : null,
        address: validatedData.address,
        skills: validatedData.skills,
        activityGroup: validatedData.activityGroup,
        bio: validatedData.bio,
        roleId: memberRole?.id,
        joinDate: new Date()
      },
      include: {
        role: {
          select: {
            id: true,
            name: true,
            permissions: true
          }
        }
      }
    });

    // Tạo JWT token
    const token = jwt.sign({ memberId: member.id }, process.env.JWT_SECRET, {
      expiresIn: process.env.JWT_EXPIRES_IN || '7d'
    });

    // Loại bỏ password khỏi response
    const { password: _password, ...memberResponse } = member;

    res.status(201).json({
      success: true,
      message: 'Đăng ký thành công',
      data: {
        member: memberResponse,
        token
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/auth/login
 * Đăng nhập
 */
router.post('/login', async (req, res, next) => {
  try {
    // Validate dữ liệu đầu vào
    const validatedData = loginSchema.parse(req.body);

    // Tìm member theo email
    const member = await prisma.member.findUnique({
      where: { email: validatedData.email },
      include: {
        role: {
          select: {
            id: true,
            name: true,
            permissions: true
          }
        }
      }
    });

    if (!member) {
      return res.status(401).json({
        success: false,
        message: 'Email hoặc mật khẩu không đúng'
      });
    }

    // Kiểm tra tài khoản có bị vô hiệu hóa không
    if (member.status !== 'ACTIVE') {
      return res.status(401).json({
        success: false,
        message: `Tài khoản đã bị ${member.status === 'SUSPENDED' ? 'tạm khóa' : 'vô hiệu hóa'}`
      });
    }

    // Kiểm tra mật khẩu
    const isPasswordValid = await bcrypt.compare(validatedData.password, member.password);

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Email hoặc mật khẩu không đúng'
      });
    }

    // Tạo JWT token
    const token = jwt.sign({ memberId: member.id }, process.env.JWT_SECRET, {
      expiresIn: process.env.JWT_EXPIRES_IN || '7d'
    });

    // Trả về thông tin member (không bao gồm password)
    const { password: _password, ...memberResponse } = member;

    res.json({
      success: true,
      message: 'Đăng nhập thành công',
      data: {
        member: memberResponse,
        token
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/auth/me
 * Lấy thông tin member hiện tại
 */
router.get('/me', authenticate, async (req, res, next) => {
  try {
    // Lấy thông tin chi tiết của member (đã có từ middleware authenticate)
    const member = await prisma.member.findUnique({
      where: { id: req.user.id },
      include: {
        role: {
          select: {
            id: true,
            name: true,
            description: true,
            permissions: true
          }
        }
      },
      select: {
        id: true,
        memberCode: true,
        email: true,
        fullName: true,
        phone: true,
        dateOfBirth: true,
        address: true,
        avatarUrl: true,
        bio: true,
        role: true,
        status: true,
        totalPoints: true,
        skills: true,
        activityGroup: true,
        joinDate: true,
        createdAt: true,
        updatedAt: true
      }
    });

    res.json({
      success: true,
      data: { member }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/auth/logout
 * Đăng xuất (chỉ là placeholder, JWT stateless)
 */
router.post('/logout', authenticate, (req, res) => {
  res.json({
    success: true,
    message: 'Đăng xuất thành công'
  });
});

module.exports = router;
