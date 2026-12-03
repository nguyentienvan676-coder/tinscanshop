/* =========================================================
   TINSCAN — Cấu hình thương hiệu & kênh nhận đơn
   Chỉ cần sửa file này, toàn bộ website sẽ cập nhật theo.
   ========================================================= */
window.TINSCAN_CONFIG = {
  brand: "TINSCAN",

  // Hotline hiển thị ở header/footer
  hotline: "0969765548",
  hotlineDisplay: "0969 765 548",

  // Số Zalo nhận đơn (đổi thành số Zalo thật của bạn)
  zaloPhone: "0969765548",
  zaloOa: "https://zalo.me/0969765548",

  email: "donhang@tinscan.vn",

  /* ---------------------------------------------------------
     TÀI KHOẢN NHẬN CHUYỂN KHOẢN (hiện QR VietQR ở trang đặt hàng)
     - bankId: mã BIN hoặc tên viết tắt NAPAS
       970436 = Vietcombank, 970415 = Vietinbank (ICB),
       970422 = MBBank, 970407 = Techcombank, 970416 = ACB,
       970432 = VPBank, 970423 = TPBank, 970403 = Sacombank...
     - accountNumber: số tài khoản (hoặc số định danh/bí danh)
     - accountName: tên chủ tài khoản (không dấu)
     ⚠️ THAY 3 GIÁ TRỊ DƯỚI ĐÂY BẰNG TÀI KHOẢN THẬT CỦA BẠN
     --------------------------------------------------------- */
  bank: {
    bankId: "970407",
    displayName: "Techcombank",
    accountNumber: "9969765548",
    accountName: "NGUYENVANTIEN"
  },

  // Tiền tố mã đơn
  orderPrefix: "TS",

  /* ---------------------------------------------------------
     GỬI ĐƠN TỰ ĐỘNG VỀ ZALO (tuỳ chọn)
     Website tĩnh không thể gọi trực tiếp API Zalo OA vì cần
     access_token bí mật. Cách chuẩn: dựng 1 webhook trung gian
     (Zalo OA + server nhỏ / n8n / Make / Google Apps Script),
     webhook đó nhận JSON đơn hàng rồi gọi API Zalo để bắn tin
     vào nhóm Zalo hoặc Zalo OA của bạn.

     Dán URL webhook vào đây, ví dụ:
     webhookUrl: "https://script.google.com/macros/s/xxxx/exec"

     Để trống "" thì đơn chỉ lưu trên máy khách + nút gửi Zalo
     thủ công vẫn hoạt động.
     --------------------------------------------------------- */
  webhookUrl: ""
};
