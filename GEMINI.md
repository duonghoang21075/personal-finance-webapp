# Quy chuẩn Dự án: Webapp Quản lý Tài chính Cá nhân

Tài liệu này định nghĩa các quy chuẩn kỹ thuật bắt buộc, áp dụng xuyên suốt mọi chặng phát triển của dự án **Personal Finance Webapp**.

## 1. Tech Stack

- **Backend (`backend/`)**: NestJS (TypeScript `strict: true`), Prisma ORM, PostgreSQL 16, Redis 7.
- **Frontend (`frontend/`)**: React + Vite + TypeScript.

## 2. Quy tắc Tiền tệ & Số liệu Tài chính

- **Cơ sở dữ liệu (Prisma Schema)**: Mọi trường lưu trữ số tiền, số dư, hạn mức ngân sách **bắt buộc** sử dụng kiểu `@db.Decimal(15, 2)`.
- **Tính toán nghiệp vụ (Backend)**: Bắt buộc sử dụng `Prisma.Decimal` khi thực hiện cộng, trừ, nhân, chia, so sánh số tiền/số dư.
- **Cấm tuyệt đối**: Không sử dụng kiểu `float` hay `number` thô của JavaScript/TypeScript cho các phép tính liên quan đến số dư hoặc giao dịch tiền tệ để tránh sai số dấu phẩy động.

## 3. Múi giờ chuẩn

- Múi giờ chuẩn của toàn hệ thống là **`Asia/Ho_Chi_Minh` (`UTC+7`)**.
- Mọi thao tác tổng hợp báo cáo theo ngày/tháng, tính chu kỳ ngân sách và lập lịch giao dịch định kỳ phải tuân thủ múi giờ `Asia/Ho_Chi_Minh`.

## 4. Cấu trúc JSON Response thống nhất

Mọi API endpoint phải trả về cấu trúc JSON đồng nhất như sau:

- **Thành công**:
  ```json
  {
    "code": 1000,
    "message": "Success",
    "data": <payload>
  }
  ```

- **Thất bại**:
  ```json
  {
    "code": <1001-9999>,
    "message": "Mô tả lỗi chi tiết",
    "data": null
  }
  ```

## 5. Bảng Dải Mã Lỗi Nội Bộ

| Dải mã | Phạm vi / Ý nghĩa |
| :--- | :--- |
| `1000` | Thành công |
| `1001–1099` | Validation & Lỗi dữ liệu đầu vào |
| `1100–1199` | Auth, Token & Phân quyền |
| `2000–2099` | Ví & Chuyển tiền giữa các ví |
| `3000–3099` | Giao dịch & Danh mục |
| `4000–4099` | Ngân sách & Giao dịch định kỳ |
| `9999` | Lỗi hệ thống không xác định |

## 6. Quy chuẩn API & Backend

- **Global Prefix**: `api/v1` (ví dụ: `GET /api/v1/health`).
- **Validation**: Sử dụng `class-validator` + `class-transformer` kết hợp `ValidationPipe({ whitelist: true, transform: true })`.
- **Error Handling**: Ném `BusinessException(code, message, httpStatus)` cho mọi lỗi nghiệp vụ để `HttpExceptionFilter` chuẩn hóa JSON response.
