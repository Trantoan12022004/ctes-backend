const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Bắt đầu seed dữ liệu mẫu...');

  // Tạo roles (vai trò)
  const roles = await Promise.all([
    prisma.role.create({
      data: {
        name: 'Admin',
        description: 'Quản trị viên hệ thống - toàn quyền',
        permissions: {
          all: true,
          canManageMembers: true,
          canManageEvents: true,
          canManageShop: true,
          canViewReports: true
        }
      }
    }),
    prisma.role.create({
      data: {
        name: 'Captain',
        description: 'Đội trưởng - quản lý nhóm và sự kiện',
        permissions: {
          canManageEvents: true,
          canManageShop: true,
          canViewReports: true,
          canManageRegistrations: true
        }
      }
    }),
    prisma.role.create({
      data: {
        name: 'Member',
        description: 'Thành viên - tham gia hoạt động',
        permissions: {
          canJoinEvents: true,
          canViewEvents: true,
          canShop: true
        }
      }
    })
  ]);

  // Tạo thành viên mẫu
  const hashedPassword = await bcrypt.hash('admin123', 10);
  const captainPassword = await bcrypt.hash('captain123', 10);
  const memberPassword = await bcrypt.hash('member123', 10);

  const admin = await prisma.member.create({
    data: {
      memberCode: 'ADMIN001',
      fullName: 'CTES Administrator',
      email: 'admin@ctes.edu.vn',
      password: hashedPassword,
      phone: '0901234567',
      dateOfBirth: new Date('1990-01-01'),
      roleId: roles[0].id, // Admin role
      joinDate: new Date('2024-01-01'),
      bio: 'Quản trị viên hệ thống CTES',
      activityGroup: 'Quản lý'
    }
  });

  const captain = await prisma.member.create({
    data: {
      memberCode: 'CAP001',
      fullName: 'Nguyễn Văn Anh',
      email: 'captain@ctes.edu.vn',
      password: captainPassword,
      phone: '0123456789',
      dateOfBirth: new Date('1995-03-15'),
      address: '123 Đường Lê Lợi, Quận 1, TP.HCM',
      roleId: roles[1].id, // Captain role
      totalPoints: 150,
      joinDate: new Date('2024-02-01'),
      bio: 'Đội trưởng nhóm tình nguyện CTES',
      skills: 'Tổ chức sự kiện, Quản lý nhóm',
      activityGroup: 'Hoạt động cộng đồng',
      emergencyContact: 'Nguyễn Thị Mai',
      emergencyPhone: '0987654321'
    }
  });

  const members = await Promise.all([
    prisma.member.create({
      data: {
        memberCode: 'MEM001',
        fullName: 'Trần Thị Bích',
        email: 'member1@ctes.edu.vn',
        password: memberPassword,
        phone: '0987654321',
        dateOfBirth: new Date('2000-05-20'),
        address: '456 Đường Nguyễn Huệ, Quận 3, TP.HCM',
        roleId: roles[2].id, // Member role
        totalPoints: 80,
        joinDate: new Date('2024-03-01'),
        bio: 'Sinh viên năm 3 tham gia hoạt động tình nguyện',
        skills: 'Thiết kế đồ họa, Nhiếp ảnh',
        activityGroup: 'Truyền thông'
      }
    }),
    prisma.member.create({
      data: {
        memberCode: 'MEM002',
        fullName: 'Lê Văn Cường',
        email: 'member2@ctes.edu.vn',
        password: memberPassword,
        phone: '0369852147',
        dateOfBirth: new Date('1999-08-10'),
        address: '789 Đường Võ Văn Tần, Quận 5, TP.HCM',
        roleId: roles[2].id, // Member role
        totalPoints: 120,
        joinDate: new Date('2024-03-15'),
        bio: 'Tình nguyện viên tích cực tham gia các hoạt động',
        skills: 'Lập trình, Quản lý logistics',
        activityGroup: 'Kỹ thuật'
      }
    })
  ]);

  // Tạo danh mục sự kiện
  const eventCategories = await Promise.all([
    prisma.eventCategory.create({
      data: {
        name: 'Hoạt động nhân đạo',
        description: 'Các hoạt động hỗ trợ cộng đồng, từ thiện',
        points: 20,
        colorCode: '#e74c3c'
      }
    }),
    prisma.eventCategory.create({
      data: {
        name: 'Bảo vệ môi trường',
        description: 'Các hoạt động bảo vệ và cải thiện môi trường',
        points: 15,
        colorCode: '#27ae60'
      }
    }),
    prisma.eventCategory.create({
      data: {
        name: 'Giáo dục',
        description: 'Hoạt động giáo dục, đào tạo, chia sẻ kiến thức',
        points: 18,
        colorCode: '#3498db'
      }
    })
  ]);

  // Tạo sự kiện mẫu
  const event1 = await prisma.event.create({
    data: {
      title: 'Hiến máu nhân đạo 2024',
      description:
        'Chương trình hiến máu tình nguyện hỗ trợ bệnh viện địa phương. Mục tiêu thu thập 200 đơn vị máu để cứu giúp các bệnh nhân cần máu.',
      categoryId: eventCategories[0].id,
      location: 'Trường Đại học Công nghệ Thông tin - TP.HCM',
      startDatetime: new Date('2024-12-15T08:00:00Z'),
      endDatetime: new Date('2024-12-15T17:00:00Z'),
      registrationDeadline: new Date('2024-12-10T23:59:59Z'),
      maxParticipants: 100,
      status: 'PUBLISHED',
      organizerId: captain.id,
      budget: 5000000,
      requirements: 'Tuổi từ 18-60, cân nặng trên 45kg, sức khỏe tốt',
      imageUrl: 'https://example.com/blood-donation.jpg'
    }
  });

  const event2 = await prisma.event.create({
    data: {
      title: 'Dọn dẹp công viên Tao Đàn',
      description:
        'Hoạt động dọn dẹp và trồng cây xanh tại công viên Tao Đàn nhằm tạo không gian xanh, sạch, đẹp cho cộng đồng.',
      categoryId: eventCategories[1].id,
      location: 'Công viên Tao Đàn, Quận 1, TP.HCM',
      startDatetime: new Date('2024-12-20T07:00:00Z'),
      endDatetime: new Date('2024-12-20T11:00:00Z'),
      registrationDeadline: new Date('2024-12-18T23:59:59Z'),
      maxParticipants: 50,
      status: 'DRAFT',
      organizerId: captain.id,
      budget: 2000000,
      requirements: 'Sức khỏe tốt, mang theo găng tay và nước uống',
      imageUrl: 'https://example.com/park-cleanup.jpg'
    }
  });

  const _event3 = await prisma.event.create({
    data: {
      title: 'Lớp học miễn phí cho trẻ em vùng khó khăn',
      description:
        'Tổ chức lớp học miễn phí dạy Tiếng Anh và Tin học cơ bản cho trẻ em vùng khó khăn.',
      categoryId: eventCategories[2].id,
      location: 'Trung tâm văn hóa Quận 8, TP.HCM',
      startDatetime: new Date('2024-12-25T14:00:00Z'),
      endDatetime: new Date('2024-12-25T17:00:00Z'),
      registrationDeadline: new Date('2024-12-22T23:59:59Z'),
      maxParticipants: 20,
      status: 'PUBLISHED',
      organizerId: admin.id,
      budget: 1500000,
      requirements: 'Có kiến thức Tiếng Anh hoặc Tin học, kiên nhẫn với trẻ em'
    }
  });

  // Tạo đăng ký tham gia sự kiện
  const registrations = await Promise.all([
    prisma.eventRegistration.create({
      data: {
        eventId: event1.id,
        memberId: members[0].id,
        status: 'CONFIRMED',
        notes: 'Đã tham gia hiến máu lần trước'
      }
    }),
    prisma.eventRegistration.create({
      data: {
        eventId: event1.id,
        memberId: members[1].id,
        status: 'REGISTERED'
      }
    }),
    prisma.eventRegistration.create({
      data: {
        eventId: event2.id,
        memberId: members[0].id,
        status: 'REGISTERED'
      }
    })
  ]);

  // Tạo điểm danh cho một số đăng ký
  await prisma.eventAttendance.create({
    data: {
      registrationId: registrations[0].id,
      checkInTime: new Date('2024-12-15T08:30:00Z'),
      checkOutTime: new Date('2024-12-15T16:30:00Z'),
      createdBy: captain.id
    }
  });

  // Tạo danh mục sản phẩm
  const productCategories = await Promise.all([
    prisma.productCategory.create({
      data: {
        name: 'Áo quần',
        description: 'Áo thun, áo khoác với logo CTES',
        imageUrl: 'https://example.com/clothing-category.jpg'
      }
    }),
    prisma.productCategory.create({
      data: {
        name: 'Phụ kiện',
        description: 'Ly, túi, sticker và các phụ kiện khác',
        imageUrl: 'https://example.com/accessories-category.jpg'
      }
    }),
    prisma.productCategory.create({
      data: {
        name: 'Văn phòng phẩm',
        description: 'Sổ tay, bút, và các đồ dùng văn phòng',
        imageUrl: 'https://example.com/stationery-category.jpg'
      }
    })
  ]);

  // Tạo sản phẩm mẫu
  const products = await Promise.all([
    prisma.product.create({
      data: {
        name: 'Áo thun CTES Cotton',
        description: 'Áo thun cotton 100% cao cấp với logo CTES thêu tinh tế',
        categoryId: productCategories[0].id,
        price: 150000,
        costPrice: 80000,
        stockQuantity: 50,
        minStockLevel: 10,
        sku: 'CTES-TSHIRT-001',
        images: ['https://example.com/tshirt-front.jpg', 'https://example.com/tshirt-back.jpg'],
        specifications: {
          material: '100% Cotton',
          sizes: ['S', 'M', 'L', 'XL'],
          colors: ['Trắng', 'Xanh navy', 'Đen'],
          weight: '180gsm'
        },
        createdBy: admin.id
      }
    }),
    prisma.product.create({
      data: {
        name: 'Ly giữ nhiệt CTES',
        description: 'Ly giữ nhiệt inox 304 cao cấp, dung tích 500ml',
        categoryId: productCategories[1].id,
        price: 200000,
        costPrice: 120000,
        stockQuantity: 30,
        minStockLevel: 5,
        sku: 'CTES-MUG-001',
        images: ['https://example.com/mug-main.jpg', 'https://example.com/mug-detail.jpg'],
        specifications: {
          material: 'Inox 304',
          capacity: '500ml',
          keepWarm: '6 giờ',
          keepCold: '12 giờ'
        },
        createdBy: captain.id
      }
    }),
    prisma.product.create({
      data: {
        name: 'Sổ tay CTES',
        description: 'Sổ tay bìa cứng, giấy in cao cấp với logo CTES',
        categoryId: productCategories[2].id,
        price: 50000,
        costPrice: 25000,
        stockQuantity: 100,
        minStockLevel: 20,
        sku: 'CTES-NOTEBOOK-001',
        images: ['https://example.com/notebook.jpg'],
        specifications: {
          pages: 200,
          size: 'A5',
          paper: 'Giấy in 80gsm',
          binding: 'Khóa xoắn'
        },
        createdBy: admin.id
      }
    })
  ]);

  // Tạo đơn hàng mẫu
  const order1 = await prisma.order.create({
    data: {
      orderCode: 'ORD001',
      customerName: 'Trần Thị Bích',
      customerEmail: 'member1@ctes.edu.vn',
      customerPhone: '0987654321',
      customerAddress: '456 Đường Nguyễn Huệ, Quận 3, TP.HCM',
      totalAmount: 350000,
      discountAmount: 0,
      finalAmount: 350000,
      paymentMethod: 'BANK_TRANSFER',
      paymentStatus: 'PAID',
      orderStatus: 'DELIVERED',
      notes: 'Giao hàng vào buổi chiều',
      processedBy: captain.id
    }
  });

  const _order2 = await prisma.order.create({
    data: {
      orderCode: 'ORD002',
      customerName: 'Lê Văn Cường',
      customerEmail: 'member2@ctes.edu.vn',
      customerPhone: '0369852147',
      customerAddress: '789 Đường Võ Văn Tần, Quận 5, TP.HCM',
      totalAmount: 200000,
      discountAmount: 10000,
      finalAmount: 190000,
      paymentMethod: 'MOMO',
      paymentStatus: 'PAID',
      orderStatus: 'PROCESSING',
      processedBy: captain.id
    }
  });

  // Tạo chi tiết đơn hàng
  await Promise.all([
    prisma.orderItem.create({
      data: {
        orderId: order1.id,
        productId: products[0].id,
        quantity: 1,
        unitPrice: 150000,
        totalPrice: 150000
      }
    }),
    prisma.orderItem.create({
      data: {
        orderId: order1.id,
        productId: products[1].id,
        quantity: 1,
        unitPrice: 200000,
        totalPrice: 200000
      }
    })
  ]);

  // Tạo thông báo mẫu
  const notification1 = await prisma.notification.create({
    data: {
      title: 'Thông báo: Sự kiện hiến máu sắp diễn ra',
      content:
        'Sự kiện hiến máu nhân đạo 2024 sẽ được tổ chức vào ngày 15/12. Mời các bạn đăng ký tham gia.',
      type: 'EVENT',
      targetType: 'ALL',
      isReadRequired: true,
      sentAt: new Date(),
      createdBy: admin.id
    }
  });

  const _notification2 = await prisma.notification.create({
    data: {
      title: 'Cập nhật: Sản phẩm mới trong shop',
      content: 'Chúng tôi đã thêm sổ tay CTES mới vào shop. Hãy xem ngay!',
      type: 'SHOP',
      targetType: 'ROLE',
      targetIds: [roles[2].id], // Chỉ gửi cho Member
      createdBy: captain.id
    }
  });

  // Tạo trạng thái đã đọc thông báo
  await Promise.all([
    prisma.notificationRead.create({
      data: {
        notificationId: notification1.id,
        memberId: members[0].id
      }
    }),
    prisma.notificationRead.create({
      data: {
        notificationId: notification1.id,
        memberId: captain.id
      }
    })
  ]);

  console.log('✅ Seed dữ liệu thành công!');
  console.log('\n📊 Dữ liệu đã tạo:');
  console.log(`- Roles: ${await prisma.role.count()}`);
  console.log(`- Members: ${await prisma.member.count()}`);
  console.log(`- Event Categories: ${await prisma.eventCategory.count()}`);
  console.log(`- Events: ${await prisma.event.count()}`);
  console.log(`- Event Registrations: ${await prisma.eventRegistration.count()}`);
  console.log(`- Event Attendances: ${await prisma.eventAttendance.count()}`);
  console.log(`- Product Categories: ${await prisma.productCategory.count()}`);
  console.log(`- Products: ${await prisma.product.count()}`);
  console.log(`- Orders: ${await prisma.order.count()}`);
  console.log(`- Order Items: ${await prisma.orderItem.count()}`);
  console.log(`- Notifications: ${await prisma.notification.count()}`);
  console.log(`- Notification Reads: ${await prisma.notificationRead.count()}`);

  console.log('\n🔑 Tài khoản test:');
  console.log('👨‍💼 Admin: admin@ctes.edu.vn / admin123');
  console.log('👨‍✈️ Captain: captain@ctes.edu.vn / captain123');
  console.log('👤 Member 1: member1@ctes.edu.vn / member123');
  console.log('👤 Member 2: member2@ctes.edu.vn / member123');

  console.log('\n📋 Dữ liệu mẫu bao gồm:');
  console.log('- 3 vai trò: Admin, Captain, Member');
  console.log('- 4 thành viên với thông tin đầy đủ');
  console.log('- 3 danh mục sự kiện và 3 sự kiện mẫu');
  console.log('- Đăng ký và điểm danh sự kiện');
  console.log('- 3 danh mục sản phẩm và 3 sản phẩm');
  console.log('- 2 đơn hàng với chi tiết');
  console.log('- Hệ thống thông báo và theo dõi đã đọc');
}

main()
  .catch(e => {
    console.error('❌ Lỗi khi seed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
