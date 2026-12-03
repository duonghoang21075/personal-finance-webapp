# FinTrack — Webapp Quản lý Tài chính Cá nhân

Hệ thống quản lý tài chính cá nhân full-stack gồm Backend **NestJS** (TypeScript `strict`, Prisma ORM, PostgreSQL 16, Redis 7) và Frontend **React + Vite + TypeScript + Tailwind CSS + Recharts**, đóng gói hoàn chỉnh bằng **Docker Compose** với Nginx Reverse Proxy.

## Kiến trúc & Tính năng chính

- **Xác thực & Bảo mật**: JWT Access Token (`15m`) + Refresh Token Rotation (`7d`) trên Redis, Logout Blacklist (`jti`), và phân quyền chống truy cập chéo (IDOR) trên toàn bộ tài nguyên.
- **Ví & Chuyển tiền nội bộ**: Quản lý nhiều ví (`CASH`, `BANK`, `E_WALLET`, `CREDIT_CARD`), chuyển tiền đảm bảo ACID (`prisma.$transaction()` + `Prisma.Decimal`) và chống trùng lặp bằng `Idempotency-Key` trên Redis.
- **Sổ giao dịch & Import/Export**: Lọc đa điều kiện, phân trang, xuất báo cáo `.xlsx`/`.csv` bằng `exceljs` và nhập hàng loạt `.csv` nguyên tử.
- **Ngân sách & Cảnh báo tức thời**: Tính toán chi tiêu theo cấu trúc cây danh mục cha - con, cảnh báo ngay khi giao dịch chạm ngưỡng `>= 80%` hoặc vượt `100%`.
- **Giao dịch định kỳ tự động**: Cron Job (`00:05` hằng ngày, `Asia/Ho_Chi_Minh`) với Redis Distributed Lock (`NX EX 300`), phát sự kiện nội bộ qua `EventEmitter2` và nút chạy thử ngay.
- **Thống kê biểu đồ**: KPI tổng tài sản/thu/chi/ròng, biểu đồ Donut chi tiêu theo danh mục, biểu đồ dòng tiền theo ngày/tháng với **Redis Cache-Aside** (TTL `60s`) và tự động xóa cache khi dữ liệu thay đổi.

---

## 1. Cấu hình biến môi trường

Sao chép file mẫu `.env.example` thành `.env` ở thư mục gốc (và chỉnh sửa mật khẩu/secret nếu triển khai production):

```bash
cp .env.example .env
```

---

## 2. Khởi chạy toàn hệ thống bằng Docker Compose

Chạy lệnh sau tại thư mục gốc của dự án:

```bash
docker compose up -d --build
```

Kiểm tra trạng thái 4 container (`pfm_postgres`, `pfm_redis`, `pfm_backend`, `pfm_frontend`):

```bash
docker compose ps
```

*(Tùy chọn — nếu khởi chạy trên cơ sở dữ liệu mới hoàn toàn, nạp dữ liệu mẫu tiếng Việt và tài khoản demo bằng lệnh)*:

```bash
docker compose exec backend npx prisma db seed
```

---

## 3. Danh sách cổng & Đường dẫn truy cập

| Dịch vụ | URL truy cập | Mô tả |
| :--- | :--- | :--- |
| **Webapp (Frontend + Nginx Proxy)** | http://localhost | Giao diện người dùng React (cổng `80`), tự động proxy `/api/*` sang Backend |
| **Swagger UI (API Docs)** | http://localhost:3000/api/docs | Tài liệu OpenAPI tương tác hỗ trợ Bearer Auth |
| **Backend Health Check** | http://localhost/api/v1/health | Kiểm tra trạng thái API qua Nginx Proxy |
| **PostgreSQL 16** | `localhost:5432` | Cơ sở dữ liệu chính (`TZ=Asia/Ho_Chi_Minh`) |
| **Redis 7** | `localhost:6379` | Session/Refresh Token, Blacklist, Idempotency, Cache & Cron Lock |

---

## 4. Tài khoản Demo

- **Email**: `demo@haui.edu.vn`
- **Mật khẩu**: `123456`
- Có thể nhấn nút **"Điền nhanh tài khoản Demo"** ngay tại màn hình Đăng nhập.
