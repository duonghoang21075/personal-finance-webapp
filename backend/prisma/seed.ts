import { Prisma, PrismaClient, TransactionType, WalletType } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

interface SeedCategory {
  id: number;
  name: string;
  type: TransactionType;
  icon: string;
  color: string;
  children: Array<{
    id: number;
    name: string;
    icon: string;
    color: string;
  }>;
}

const DEFAULT_CATEGORIES: SeedCategory[] = [
  {
    id: 1,
    name: 'Ăn uống',
    type: TransactionType.EXPENSE,
    icon: 'utensils',
    color: '#F97316',
    children: [
      { id: 101, name: 'Ăn sáng / Trưa / Tối', icon: 'bowl-food', color: '#FB923C' },
      { id: 102, name: 'Cà phê & Đồ uống', icon: 'coffee', color: '#EA580C' },
      { id: 103, name: 'Đi chợ / Siêu thị', icon: 'shopping-basket', color: '#FDBA74' },
    ],
  },
  {
    id: 2,
    name: 'Di chuyển',
    type: TransactionType.EXPENSE,
    icon: 'car',
    color: '#3B82F6',
    children: [
      { id: 201, name: 'Xăng xe', icon: 'fuel', color: '#60A5FA' },
      { id: 202, name: 'Gửi xe / Cầu đường', icon: 'parking', color: '#2563EB' },
      { id: 203, name: 'Grab / Taxi / Xe buýt', icon: 'bus', color: '#93C5FD' },
    ],
  },
  {
    id: 3,
    name: 'Nhà cửa & Hóa đơn',
    type: TransactionType.EXPENSE,
    icon: 'home',
    color: '#8B5CF6',
    children: [
      { id: 301, name: 'Tiền thuê nhà', icon: 'key', color: '#A78BFA' },
      { id: 302, name: 'Điện / Nước / Internet', icon: 'zap', color: '#7C3AED' },
      { id: 303, name: 'Sửa chữa & Đồ gia dụng', icon: 'wrench', color: '#C4B5FD' },
    ],
  },
  {
    id: 4,
    name: 'Mua sắm & Giải trí',
    type: TransactionType.EXPENSE,
    icon: 'shopping-bag',
    color: '#EC4899',
    children: [
      { id: 401, name: 'Quần áo & Phụ kiện', icon: 'shirt', color: '#F472B6' },
      { id: 402, name: 'Phim ảnh / Du lịch', icon: 'film', color: '#DB2777' },
      { id: 403, name: 'Quà tặng & Hiếu hỷ', icon: 'gift', color: '#F9A8D4' },
    ],
  },
  {
    id: 5,
    name: 'Học tập & Sức khỏe',
    type: TransactionType.EXPENSE,
    icon: 'heart-pulse',
    color: '#14B8A6',
    children: [
      { id: 501, name: 'Sách vở / Khóa học', icon: 'book-open', color: '#2DD4BF' },
      { id: 502, name: 'Khám chữa bệnh / Thuốc', icon: 'stethoscope', color: '#0D9488' },
      { id: 503, name: 'Thể thao / Gym', icon: 'dumbbell', color: '#5EEAD4' },
    ],
  },
  {
    id: 6,
    name: 'Lương & Phụ cấp',
    type: TransactionType.INCOME,
    icon: 'wallet',
    color: '#10B981',
    children: [
      { id: 601, name: 'Lương chính', icon: 'banknote', color: '#34D399' },
      { id: 602, name: 'Thưởng / Phụ cấp', icon: 'award', color: '#059669' },
      { id: 603, name: 'Làm thêm / Freelance', icon: 'laptop', color: '#6EE7B7' },
    ],
  },
  {
    id: 7,
    name: 'Đầu tư & Lãi suất',
    type: TransactionType.INCOME,
    icon: 'trending-up',
    color: '#22C55E',
    children: [
      { id: 701, name: 'Lãi tiết kiệm', icon: 'piggy-bank', color: '#4ADE80' },
      { id: 702, name: 'Cổ tức / Chứng khoán', icon: 'line-chart', color: '#16A34A' },
      { id: 703, name: 'Thu nhập khác', icon: 'plus-circle', color: '#86EFAC' },
    ],
  },
];

async function main() {
  console.log('Seeding default system categories...');

  for (const parent of DEFAULT_CATEGORIES) {
    await prisma.category.upsert({
      where: { id: parent.id },
      update: {
        name: parent.name,
        type: parent.type,
        icon: parent.icon,
        color: parent.color,
        userId: null,
        parentId: null,
        deletedAt: null,
      },
      create: {
        id: parent.id,
        name: parent.name,
        type: parent.type,
        icon: parent.icon,
        color: parent.color,
        userId: null,
        parentId: null,
      },
    });

    for (const child of parent.children) {
      await prisma.category.upsert({
        where: { id: child.id },
        update: {
          name: child.name,
          type: parent.type,
          icon: child.icon,
          color: child.color,
          userId: null,
          parentId: parent.id,
          deletedAt: null,
        },
        create: {
          id: child.id,
          name: child.name,
          type: parent.type,
          icon: child.icon,
          color: child.color,
          userId: null,
          parentId: parent.id,
        },
      });
    }
  }

  // Reset sequence for categories table so subsequent inserts do not collide with seeded IDs
  await prisma.$executeRawUnsafe(
    `SELECT setval(pg_get_serial_sequence('categories', 'id'), COALESCE((SELECT MAX(id) FROM categories), 1), true);`,
  );

  console.log('Seeding demo user...');
  const passwordHash = await bcrypt.hash('123456', 10);
  const demoUser = await prisma.user.upsert({
    where: { email: 'demo@haui.edu.vn' },
    update: {
      fullName: 'Người dùng Demo',
      currency: 'VND',
    },
    create: {
      email: 'demo@haui.edu.vn',
      passwordHash,
      fullName: 'Người dùng Demo',
      currency: 'VND',
    },
  });

  console.log('Seeding demo wallets...');
  const demoWallets = [
    {
      id: 1,
      name: 'Ví tiền mặt',
      type: WalletType.CASH,
      initialBalance: new Prisma.Decimal('2000000.00'),
    },
    {
      id: 2,
      name: 'Tài khoản MB Bank',
      type: WalletType.BANK,
      initialBalance: new Prisma.Decimal('15000000.00'),
    },
    {
      id: 3,
      name: 'Ví điện tử MoMo',
      type: WalletType.E_WALLET,
      initialBalance: new Prisma.Decimal('1500000.00'),
    },
  ];

  for (const wallet of demoWallets) {
    await prisma.wallet.upsert({
      where: { id: wallet.id },
      update: {
        name: wallet.name,
        type: wallet.type,
        deletedAt: null,
      },
      create: {
        id: wallet.id,
        userId: demoUser.id,
        name: wallet.name,
        type: wallet.type,
        initialBalance: wallet.initialBalance,
        balance: wallet.initialBalance,
      },
    });
  }

  await prisma.$executeRawUnsafe(
    `SELECT setval(pg_get_serial_sequence('wallets', 'id'), COALESCE((SELECT MAX(id) FROM wallets), 1), true);`,
  );

  console.log('Seed completed successfully!');
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
