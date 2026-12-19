# AI Learning Assistant – Trợ lý học tập thông minh hỗ trợ hỏi đáp theo tài liệu với AI

**Đồ án chuyên ngành** – Ngành Công nghệ thông tin, Khoa Toán – Tin, Trường Đại học Sư phạm – Đại học Đà Nẵng.

- **Sinh viên thực hiện:** Trần Hồ Trung Hậu (MSSV: `3120224053`)
- **Giảng viên hướng dẫn:** Phạm Dương Thu Hằng
- **Video demo giao diện & chức năng:** *[Xem video demo trên YouTube](https://youtu.be/JImoZnnka8k)*

## Tính năng chính

- **Quản lý và trích xuất tài liệu:** Hỗ trợ tải lên các định dạng `.docx`, `.pdf`, `.txt`; tự động trích xuất văn bản và phân đoạn (chunking tối đa 700 ký tự, trùng lặp 100 ký tự) để phục vụ truy xuất.
- **Hỏi đáp AI bám sát tài liệu (RAG & BM25):** Xếp hạng đoạn văn bản liên quan bằng thuật toán BM25 (`k1 = 1.5`, `b = 0.75`), hỗ trợ 3 mức độ phản hồi (*Nhanh*, *Sâu*, *Chuyên ngành*), hiển thị câu trả lời dạng Knowledge Card kèm đối chiếu đoạn gốc và tỷ lệ xác minh căn cứ.
- **Tạo câu hỏi trắc nghiệm (Quiz):** Sinh bộ câu hỏi ôn tập tự động dựa trên tài liệu người học đã tải lên.
- **Đăng ký, đăng nhập & phân quyền (Auth + RBAC):** Quản lý tài khoản học viên (`POST /api/auth/register`, `POST /api/auth/login`), xác thực bằng token phiên và bảng điều khiển quản trị (`admin.html`) phân quyền theo vai trò (`super_admin`, `partner_manager`, `content_manager`).
- **Tích điểm & Đổi thưởng Voucher:** Tích lũy xu (tặng 120 xu khi đăng ký mới), theo dõi chuỗi ngày học (*Streak*), mua vật phẩm *Streak Freeze* và quy đổi mã voucher từ các chiến dịch đối tác (`/api/campaigns`).

## Công nghệ sử dụng

- **Frontend:** HTML5, CSS3, Vanilla JavaScript
- **Backend:** Node.js, Express 5
- **AI & Xử lý tài liệu:** Gemini API (hỗ trợ nhiều khóa API và dự phòng mô hình), `mammoth` (`.docx`), `pdf-parse` (`.pdf`), thuật toán truy xuất BM25
- **Lưu trữ:** Hệ thống tệp JSON (`server/data/`)

## Cấu trúc thư mục

```text
DoAnChuyenNganh/
├── index.html             # Trang chủ
├── documents.html         # Quản lý & tải lên tài liệu
├── chatbot.html           # Giao diện trợ lý AI hỏi đáp theo tài liệu
├── quiz.html              # Tạo và làm bài trắc nghiệm
├── rewards.html           # Đổi thưởng & voucher
├── statistics.html        # Thống kê quá trình học tập
├── login.html             # Đăng nhập
├── register.html          # Đăng ký tài khoản
├── admin.html             # Bảng điều khiển quản trị
├── css/                   # Tệp định dạng giao diện
├── js/                    # Xử lý logic phía client
└── server/
    ├── server.js          # Điểm khởi chạy Express server
    ├── package.json       # Khai báo thư viện và script chạy
    ├── .env.example       # Mẫu biến môi trường (không chứa key thật)
    ├── config/            # Cấu hình AI và hồ sơ truy vấn
    ├── controllers/       # Xử lý nghiệp vụ (auth, admin, quiz, ...)
    ├── middleware/        # Middleware xác thực & phân quyền
    ├── routes/            # Định tuyến API
    ├── services/          # Trích xuất, phân đoạn, truy xuất BM25, xác minh
    └── data/              # Lưu trữ dữ liệu cục bộ
```

## Hướng dẫn cài đặt và chạy cục bộ

### 1. Yêu cầu môi trường
- Cài đặt **Node.js** (khuyến nghị phiên bản LTS từ v18 trở lên).
- Có khóa API từ **Google AI Studio**.

### 2. Cài đặt thư viện
```bash
git clone https://github.com/trunghau-create/DoAnChuyenNganh.git
cd DoAnChuyenNganh/server
npm install
```

### 3. Cấu hình biến môi trường
Sao chép tệp `server/.env.example` thành `server/.env` và điền khóa API của bạn:

```env
PORT=3000
GEMINI_API_KEY=your_api_key_here
```

*(Lưu ý: Tệp `.env` đã được khai báo trong `.gitignore` để tránh lộ khóa API khi đưa mã nguồn lên GitHub.)*

### 4. Khởi chạy ứng dụng
Tại thư mục `server/`:

```bash
npm start
```

Mở trình duyệt và truy cập địa chỉ: `http://localhost:3000`
