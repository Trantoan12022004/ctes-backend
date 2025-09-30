# Copilot Instructions - CTES Backend

## Tổng quan dự án

Backend quản lý đội tình nguyện CTES (Computer Technology Education System). Hệ thống phục vụ sinh viên đang học tập và tìm hiểu về quản lý hoạt động tình nguyện, đơn giản cho dự án vừa và nhỏ.

## Cấu trúc kiến trúc

- **Framework**: Node.js với Express - RESTful API, javaScript

- **Database**: PostgreSQL (quan hệ, mạnh về transaction)
- **Authentication**: JWT (JSON Web Token) với RBAC (Role-Based Access Control)
- **Phân quyền**: Admin, Captain, Member
- **ORM**: Prisma (dễ sử dụng)
- Sử dụng window, power shell để dễ dàng phát triển trên Windows
- Trả lời đúng trọng tâm câu hỏi, khoong lạc đề
- **API Layers**:
  - `/auth` – Đăng nhập/đăng ký
  - `/members` – Quản lý thành viên
  - `/events` – Quản lý sự kiện, hoạt động
  - `/shops` – Quản lý shop bán hàng
  - `/reports` – Thống kê & báo cáo

## Quy trình phát triển

```bash
# Cài đặt dự án
npm install   # Cài dependencies
npm run dev   # Chạy server development
npm run build # Build production
npm run lint  # Kiểm tra code style

# Database (với Prisma ORM)
npx prisma migrate dev   # Migrate database
npm run db:seed          # Seed dữ liệu mẫu

# Testing
npm run test       # Unit test
npm run test:e2e   # End-to-End test
```

## Quy ước quan trọng

### Code Style & Quality:

- **ESLint + Prettier**: Auto-format và lint checking
- **Code phải có comment tiếng Việt giải thích rõ ràng (hướng đến người mới học)**
- **Ngôn ngữ**: Luôn phản hồi bằng tiếng Việt, code có comment giải thích bằng tiếng Việt

### Naming Conventions:

## Điểm tích hợp

**External Services**:

- Email Service (SendGrid / Nodemailer)
- File Storage (Cloudinary / AWS S3)
- Payment Gateway (Stripe / MoMo cho quỹ hoạt động)

**Dependencies chính (Node.js)**:

- `express` - Web framework
- `prisma` - ORM cho PostgreSQL
- `jsonwebtoken` - JWT authentication
- `bcrypt` - Hash password
- `zod` - Validation schema

## Cấu trúc thư mục quan trọng

```
be/
├── prisma/
│   ├── schema.prisma      # Database schema - Models: User, Event, ShopItem, etc.
│   └── seed.js           # Dữ liệu mẫu với tài khoản test
├── src/
│   ├── middleware/
│   │   ├── auth.js       # JWT authentication & RBAC authorization
│   │   └── errorHandler.js # Centralized error handling
│   ├── routes/           # API endpoints theo module
│   │   ├── auth.js       # /api/v1/auth - register, login, me
│   │   ├── members.js    # /api/v1/members - user management
│   │   ├── events.js     # /api/v1/events - event management
│   │   ├── shops.js      # /api/v1/shops - product & order management
│   │   └── reports.js    # /api/v1/reports - statistics & reporting
│   └── app.js           # Express server setup với security middleware
├── .env.example         # Environment variables template
└── README.md           # Setup instructions & API documentation
```

## Patterns quan trọng

### Authentication Flow:

- JWT stored in Authorization header: `Bearer <token>`
- Middleware `authenticate` verify token → gắn `req.user`
- Middleware `authorize(['ADMIN', 'CAPTAIN'])` check roles
- Password hash với bcrypt (10 rounds)

### Error Handling:

- Tất cả routes dùng `next(error)` → errorHandler middleware
- Prisma errors (P2002, P2025) được map thành user-friendly messages
- Zod validation errors được format rõ ràng

### Database Patterns:

- Sử dụng Prisma transactions cho complex operations (tạo đơn hàng)
- Soft delete không implement - dùng `isActive` flag
- Relations: User → Events (created), User → EventParticipants, etc.
- Enums: Role (ADMIN/CAPTAIN/MEMBER), EventStatus, etc.
