/* =========================================================
   TINSCAN — Server nhỏ (Node.js thuần, không cần npm install)
   Chạy: node server.js   →  http://localhost:3000
   Chức năng: phục vụ website + API đơn hàng + đăng nhập admin
   ========================================================= */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

/* ---------------- Đọc file .env (không cần npm install) ---------------- */
function loadEnvFile() {
  const p = path.join(__dirname, ".env");
  if (!fs.existsSync(p)) return;
  fs.readFileSync(p, "utf8").split(/\r?\n/).forEach((line) => {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) return;
    if (!process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  });
}
loadEnvFile();

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, "data");
const ORDERS_FILE = path.join(DATA_DIR, "orders.json");
const AUTH_FILE = path.join(DATA_DIR, "auth.json");
const USERS_FILE = path.join(DATA_DIR, "users.json");
const PORT = Number(process.env.PORT || 3000);

/* ---------------- Cấu hình Zalo OA (đặt biến môi trường) ----------------
   ZALO_OA_TOKEN      : access token của OA (lấy từ developers.zalo.me)
   ZALO_OA_USER_ID    : user_id Zalo của bạn (chính là người nhận đơn)
   ZALO_OA_API        : tuỳ chọn, mặc định https://openapi.zalo.me/v3.0/oa/message/cs
------------------------------------------------------------------------ */
const ZALO = {
  token: process.env.ZALO_OA_TOKEN || "",
  userId: process.env.ZALO_OA_USER_ID || "",
  api: process.env.ZALO_OA_API || "https://openapi.zalo.me/v3.0/oa/message/cs"
};

/* ---------------- Cổng thanh toán PayOS ---------------- */
const PAYOS = {
  clientId: process.env.PAYOS_CLIENT_ID || "",
  apiKey: process.env.PAYOS_API_KEY || "",
  checksumKey: process.env.PAYOS_CHECKSUM_KEY || "",
  api: "https://api-merchant.payos.vn/v2/payment-requests"
};
const PUBLIC_URL = (process.env.PUBLIC_URL || "").replace(/\/$/, "");

function payosEnabled() {
  return !!(PAYOS.clientId && PAYOS.apiKey && PAYOS.checksumKey);
}

// Chuỗi ký PayOS: sắp xếp key a-z, nối key=value&, HMAC-SHA256 bằng checksumKey
function payosSign(data) {
  const raw = Object.keys(data)
    .filter((k) => data[k] !== undefined && data[k] !== null && data[k] !== "")
    .sort()
    .map((k) => k + "=" + data[k])
    .join("&");
  return crypto.createHmac("sha256", PAYOS.checksumKey).update(raw).digest("hex");
}

async function payosCreateLink(order, baseUrl) {
  const orderCode = Number(String(order.code).replace(/\D/g, "").slice(-9)) || Date.now() % 1e9;
  const data = {
    orderCode,
    amount: Math.round(Number(order.total) || 0),
    description: String(order.code).slice(0, 25),
    cancelUrl: baseUrl + "/thanh-toan.html?pay=cancel&code=" + encodeURIComponent(order.code),
    returnUrl: baseUrl + "/thanh-toan.html?pay=return&code=" + encodeURIComponent(order.code)
  };
  const body = Object.assign({}, data, { signature: payosSign(data) });
  const res = await fetch(PAYOS.api, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-client-id": PAYOS.clientId,
      "x-api-key": PAYOS.apiKey
    },
    body: JSON.stringify(body)
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok || out.code !== "00") {
    return { ok: false, error: (out && out.desc) || "PayOS từ chối tạo link", detail: out };
  }
  const d = out.data || {};
  return { ok: true, checkoutUrl: d.checkoutUrl, qrCode: d.qrCode, orderCode: data.orderCode, paymentLinkId: d.paymentLinkId };
}

/* ---------------- Tiện ích ---------------- */
function ensureData() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(ORDERS_FILE)) fs.writeFileSync(ORDERS_FILE, "[]", "utf8");
  if (!fs.existsSync(USERS_FILE)) fs.writeFileSync(USERS_FILE, "[]", "utf8");
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    return fallback;
  }
}

function writeJson(file, value) {
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2), "utf8");
  fs.renameSync(tmp, file);
}

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

function safeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

/* ---------------- Tài khoản admin ---------------- */
function bootstrapAuth() {
  ensureData();
  if (fs.existsSync(AUTH_FILE)) return;
  const user = process.env.ADMIN_USER || "admin";
  const generated = process.env.ADMIN_PASSWORD || crypto.randomBytes(5).toString("hex"); // 10 ký tự
  const salt = crypto.randomBytes(16).toString("hex");
  writeJson(AUTH_FILE, { user, salt, hash: hashPassword(generated, salt), updatedAt: new Date().toISOString() });
  const banner = [
    "",
    "==============================================",
    " TÀI KHOẢN ADMIN TINSCAN (tạo lần đầu)",
    "   Tên đăng nhập : " + user,
    "   Mật khẩu      : " + generated,
    " Mật khẩu cũng được lưu ở: data/initial-password.txt",
    " Đổi mật khẩu ngay trong trang Quản trị.",
    "==============================================",
    ""
  ].join("\n");
  try { fs.writeFileSync(path.join(DATA_DIR, "initial-password.txt"), generated + "\n", "utf8"); } catch (e) {}
  console.log(banner);
}

function verifyLogin(user, password) {
  const auth = readJson(AUTH_FILE, null);
  if (!auth) return false;
  if (!safeEqual(user, auth.user)) return false;
  return safeEqual(hashPassword(password, auth.salt), auth.hash);
}

/* ---------------- Khách hàng ---------------- */
function normalizePhone(p) {
  return String(p || "").replace(/[\s.-]/g, "");
}
function readUsers() {
  return readJson(USERS_FILE, []);
}
function saveUsers(list) {
  writeJson(USERS_FILE, list);
}
function findUser(phone) {
  const key = normalizePhone(phone);
  return readUsers().find((u) => u.phone === key) || null;
}
function verifyUser(phone, password) {
  const u = findUser(phone);
  if (!u) return null;
  return safeEqual(hashPassword(password, u.salt), u.hash) ? u : null;
}

/* ---------------- Phiên đăng nhập ---------------- */
const sessions = new Map(); // token -> { user, exp }
const SESSION_TTL = 12 * 60 * 60 * 1000;

function createSession(user, role) {
  const token = crypto.randomBytes(32).toString("hex");
  sessions.set(token, { user, role: role || "admin", exp: Date.now() + SESSION_TTL });
  return token;
}

function getSession(req, cookieName) {
  const name = cookieName || "ts_admin";
  const cookie = req.headers.cookie || "";
  const m = cookie.match(new RegExp("(?:^|;\\s*)" + name + "=([^;]+)"));
  if (!m) return null;
  const s = sessions.get(m[1]);
  if (!s) return null;
  if (s.exp < Date.now()) {
    sessions.delete(m[1]);
    return null;
  }
  return { token: m[1], ...s };
}

function sessionCookie(token, cookieName) {
  const name = cookieName || "ts_admin";
  return name + "=" + token + "; HttpOnly; Path=/; SameSite=Lax; Max-Age=" + Math.floor(SESSION_TTL / 1000);
}

/* ---------------- Chống dò mật khẩu ---------------- */
const attempts = new Map(); // ip -> { count, until }
function tooManyAttempts(ip) {
  const a = attempts.get(ip);
  return !!(a && a.until > Date.now() && a.count >= 8);
}
function noteAttempt(ip, ok) {
  if (ok) {
    attempts.delete(ip);
    return;
  }
  const a = attempts.get(ip) || { count: 0, until: 0 };
  a.count += 1;
  a.until = Date.now() + 15 * 60 * 1000;
  attempts.set(ip, a);
}

/* ---------------- HTTP helpers ---------------- */
function json(res, code, body, extraHeaders) {
  const headers = Object.assign(
    {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type, X-Requested-With",
      "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS"
    },
    extraHeaders || {}
  );
  res.writeHead(code, headers);
  res.end(JSON.stringify(body));
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > (limit || 100 * 1024)) {
        reject(new Error("PAYLOAD_TOO_LARGE"));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (e) {
        reject(new Error("BAD_JSON"));
      }
    });
    req.on("error", reject);
  });
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2"
};

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === "/") rel = "/index.html";

  // Không cho đọc dữ liệu nội bộ
  if (/^\/(data|server\.js|\.env)(\/|$)/.test(rel)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("403 Không có quyền truy cập");
    return;
  }

  const file = path.join(ROOT, path.normalize(rel));
  if (!file.startsWith(ROOT)) {
    res.writeHead(403);
    res.end("403");
    return;
  }

  fs.readFile(file, (err, buf) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
      res.end("<h1>404</h1><p>Không tìm thấy trang.</p>");
      return;
    }
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=3600"
    });
    res.end(buf);
  });
}

/* ---------------- Zalo OA ---------------- */
async function notifyZalo(order) {
  if (!ZALO.token || !ZALO.userId) {
    return { sent: false, reason: "Chưa cấu hình ZALO_OA_TOKEN / ZALO_OA_USER_ID" };
  }
  const lines = [
    "ĐƠN MỚI #" + order.code,
    "Khách: " + order.name + " — " + order.phone,
    "Link: " + order.link
  ];
  (order.items || []).forEach((it) => {
    lines.push("• " + it.name + " — " + Number(it.qty).toLocaleString("vi-VN") + " lượt");
  });
  lines.push("Tổng: " + Number(order.total).toLocaleString("vi-VN") + "đ");
  if (order.note) lines.push("Ghi chú: " + order.note);
  const text = lines.join("\n").slice(0, 1900);

  try {
    const res = await fetch(ZALO.api, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        access_token: ZALO.token
      },
      body: JSON.stringify({
        recipient: { user_id: ZALO.userId },
        message: { text }
      })
    });
    const data = await res.json().catch(() => ({}));
    const ok = res.ok && (data.error === 0 || data.error === undefined);
    if (!ok) console.warn("[Zalo] gửi thất bại:", res.status, JSON.stringify(data).slice(0, 300));
    return { sent: ok, detail: data };
  } catch (e) {
    console.warn("[Zalo] lỗi kết nối:", e.message);
    return { sent: false, reason: e.message };
  }
}

/* ---------------- Router ---------------- */
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const pathname = url.pathname;
  const ip = (req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").toString().split(",")[0].trim();

  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type, X-Requested-With",
      "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS"
    });
    res.end();
    return;
  }

  try {
    /* --- Đăng nhập --- */
    if (pathname === "/api/login" && req.method === "POST") {
      if (tooManyAttempts(ip)) {
        return json(res, 429, { ok: false, error: "Thử quá nhiều lần. Vui lòng đợi 15 phút." });
      }
      const body = await readBody(req);
      const ok = verifyLogin(String(body.user || ""), String(body.password || ""));
      noteAttempt(ip, ok);
      if (!ok) return json(res, 401, { ok: false, error: "Sai tên đăng nhập hoặc mật khẩu." });
      const token = createSession(String(body.user), "admin");
      return json(res, 200, { ok: true }, { "Set-Cookie": sessionCookie(token, "ts_admin") });
    }

    if (pathname === "/api/logout" && req.method === "POST") {
      const s = getSession(req, "ts_admin");
      if (s) sessions.delete(s.token);
      return json(res, 200, { ok: true }, { "Set-Cookie": "ts_admin=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0" });
    }

    if (pathname === "/api/me" && req.method === "GET") {
      const s = getSession(req, "ts_admin");
      if (!s) return json(res, 401, { ok: false });
      return json(res, 200, { ok: true, user: s.user });
    }

    if (pathname === "/api/password" && req.method === "POST") {
      const s = getSession(req, "ts_admin");
      if (!s) return json(res, 401, { ok: false, error: "Chưa đăng nhập" });
      const body = await readBody(req);
      const auth = readJson(AUTH_FILE, null);
      if (!verifyLogin(auth.user, String(body.current || ""))) {
        return json(res, 400, { ok: false, error: "Mật khẩu hiện tại không đúng." });
      }
      const next = String(body.next || "");
      if (next.length < 8) return json(res, 400, { ok: false, error: "Mật khẩu mới cần ít nhất 8 ký tự." });
      const salt = crypto.randomBytes(16).toString("hex");
      writeJson(AUTH_FILE, { user: auth.user, salt, hash: hashPassword(next, salt), updatedAt: new Date().toISOString() });
      sessions.clear();
      return json(res, 200, { ok: true }, { "Set-Cookie": "ts_admin=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0" });
    }

    /* --- Khách hàng: đăng ký / đăng nhập --- */
    if (pathname === "/api/user/register" && req.method === "POST") {
      const body = await readBody(req);
      const name = String(body.name || "").trim();
      const phone = normalizePhone(body.phone);
      const password = String(body.password || "");
      if (name.length < 2) return json(res, 400, { ok: false, error: "Vui lòng nhập họ tên." });
      if (!/^0\d{9,10}$/.test(phone)) return json(res, 400, { ok: false, error: "Số điện thoại không hợp lệ (VD: 0969765548)." });
      if (password.length < 6) return json(res, 400, { ok: false, error: "Mật khẩu cần ít nhất 6 ký tự." });
      if (findUser(phone)) return json(res, 409, { ok: false, error: "Số điện thoại này đã có tài khoản, hãy đăng nhập." });
      const salt = crypto.randomBytes(16).toString("hex");
      const users = readUsers();
      users.push({
        id: "u" + Date.now().toString(36),
        name,
        phone,
        salt,
        hash: hashPassword(password, salt),
        createdAt: new Date().toISOString()
      });
      saveUsers(users);
      const token = createSession(phone, "user");
      return json(res, 200, { ok: true, user: { name, phone } }, { "Set-Cookie": sessionCookie(token, "ts_user") });
    }

    if (pathname === "/api/user/login" && req.method === "POST") {
      if (tooManyAttempts("u:" + ip)) return json(res, 429, { ok: false, error: "Thử quá nhiều lần. Vui lòng đợi 15 phút." });
      const body = await readBody(req);
      const user = verifyUser(body.phone, String(body.password || ""));
      noteAttempt("u:" + ip, !!user);
      if (!user) return json(res, 401, { ok: false, error: "Sai số điện thoại hoặc mật khẩu." });
      const token = createSession(user.phone, "user");
      return json(res, 200, { ok: true, user: { name: user.name, phone: user.phone } }, { "Set-Cookie": sessionCookie(token, "ts_user") });
    }

    if (pathname === "/api/user/logout" && req.method === "POST") {
      const s = getSession(req, "ts_user");
      if (s) sessions.delete(s.token);
      return json(res, 200, { ok: true }, { "Set-Cookie": "ts_user=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0" });
    }

    if (pathname === "/api/user/me" && req.method === "GET") {
      const s = getSession(req, "ts_user");
      if (!s) return json(res, 401, { ok: false });
      const u = findUser(s.user);
      return json(res, 200, { ok: true, user: { name: u ? u.name : "", phone: s.user } });
    }

    if (pathname === "/api/user/orders" && req.method === "GET") {
      const s = getSession(req, "ts_user");
      if (!s) return json(res, 401, { ok: false, error: "Chưa đăng nhập" });
      const mine = readJson(ORDERS_FILE, []).filter((o) => normalizePhone(o.phone) === s.user);
      return json(res, 200, { ok: true, orders: mine });
    }

    /* --- Đơn hàng: khách tạo đơn --- */
    if (pathname === "/api/orders" && req.method === "POST") {
      const body = await readBody(req, 60 * 1024);
      const name = String(body.name || "").trim();
      const phone = String(body.phone || "").replace(/[\s.-]/g, "");
      const link = String(body.link || "").trim();
      if (!name || !link) return json(res, 400, { ok: false, error: "Thiếu tên hoặc link cần tăng." });
      if (!/^0\d{9,10}$/.test(phone)) return json(res, 400, { ok: false, error: "Số điện thoại không hợp lệ." });
      if (!Array.isArray(body.items) || !body.items.length) {
        return json(res, 400, { ok: false, error: "Đơn hàng rỗng." });
      }
      const orders = readJson(ORDERS_FILE, []);
      const code = "TS" + String(Date.now()).slice(-8);
      const order = {
        code,
        name,
        phone,
        email: String(body.email || "").trim(),
        link,
        note: String(body.note || "").trim().slice(0, 500),
        payment: String(body.payment || "bank"),
        items: body.items.map((it) => ({
          id: String(it.id || ""),
          name: String(it.name || "").slice(0, 120),
          qty: Math.max(0, Number(it.qty) || 0),
          price: Math.max(0, Number(it.price) || 0)
        })),
        total: Math.max(0, Number(body.total) || 0),
        status: "pending",
        paymentStatus: "unpaid",
        createdAt: new Date().toISOString(),
        source: "web"
      };
      orders.unshift(order);
      writeJson(ORDERS_FILE, orders.slice(0, 2000));
      const zalo = await notifyZalo(order);
      console.log("[Đơn mới]", code, name, phone, order.total + "đ", zalo.sent ? "→ Zalo OK" : "→ Zalo chưa gửi");
      return json(res, 200, { ok: true, code, zaloSent: !!zalo.sent, zaloReason: zalo.reason || "" });
    }

    /* --- Đơn hàng: admin đọc / cập nhật --- */
    if (pathname === "/api/orders" && req.method === "GET") {
      const s = getSession(req, "ts_admin");
      if (!s) return json(res, 401, { ok: false, error: "Chưa đăng nhập" });
      return json(res, 200, { ok: true, orders: readJson(ORDERS_FILE, []) });
    }

    const statusMatch = pathname.match(/^\/api\/orders\/([A-Za-z0-9]+)\/status$/);
    if (statusMatch && req.method === "POST") {
      const s = getSession(req, "ts_admin");
      if (!s) return json(res, 401, { ok: false, error: "Chưa đăng nhập" });
      const body = await readBody(req);
      const allowed = ["pending", "processing", "done", "cancel"];
      const status = String(body.status || "");
      if (!allowed.includes(status)) return json(res, 400, { ok: false, error: "Trạng thái không hợp lệ." });
      const orders = readJson(ORDERS_FILE, []);
      const order = orders.find((o) => o.code === statusMatch[1]);
      if (!order) return json(res, 404, { ok: false, error: "Không tìm thấy đơn." });
      order.status = status;
      order.updatedAt = new Date().toISOString();
      writeJson(ORDERS_FILE, orders);
      return json(res, 200, { ok: true, order });
    }

    const payMatch = pathname.match(/^\/api\/orders\/([A-Za-z0-9]+)\/pay-intent$/);
    if (payMatch && req.method === "POST") {
      const orders = readJson(ORDERS_FILE, []);
      const order = orders.find((o) => o.code === payMatch[1]);
      if (!order) return json(res, 404, { ok: false, error: "Không tìm thấy đơn." });
      if (order.paymentStatus !== "paid") order.paymentStatus = "declared";
      order.declaredAt = new Date().toISOString();
      writeJson(ORDERS_FILE, orders);
      return json(res, 200, { ok: true });
    }

    const paidMatch = pathname.match(/^\/api\/orders\/([A-Za-z0-9]+)\/paid$/);
    if (paidMatch && req.method === "POST") {
      const s2 = getSession(req, "ts_admin");
      if (!s2) return json(res, 401, { ok: false, error: "Chưa đăng nhập" });
      const orders = readJson(ORDERS_FILE, []);
      const order = orders.find((o) => o.code === paidMatch[1]);
      if (!order) return json(res, 404, { ok: false, error: "Không tìm thấy đơn." });
      order.paymentStatus = "paid";
      order.paidAt = new Date().toISOString();
      if (order.status === "pending") order.status = "processing";
      writeJson(ORDERS_FILE, orders);
      return json(res, 200, { ok: true, order });
    }

    /* --- Cổng thanh toán: trạng thái + tạo link PayOS + webhook --- */
    if (pathname === "/api/pay/config" && req.method === "GET") {
      return json(res, 200, { ok: true, payos: payosEnabled(), bankFallback: true });
    }

    const payosCreate = pathname.match(/^\/api\/orders\/([A-Za-z0-9]+)\/payos$/);
    if (payosCreate && req.method === "POST") {
      if (!payosEnabled()) {
        return json(res, 503, { ok: false, error: "Chưa cấu hình PAYOS_CLIENT_ID / PAYOS_API_KEY / PAYOS_CHECKSUM_KEY trong .env" });
      }
      const orders = readJson(ORDERS_FILE, []);
      const order = orders.find((o) => o.code === payosCreate[1]);
      if (!order) return json(res, 404, { ok: false, error: "Không tìm thấy đơn." });
      const baseUrl = PUBLIC_URL || ("http://" + (req.headers.host || "localhost:" + PORT));
      try {
        const link = await payosCreateLink(order, baseUrl);
        if (!link.ok) return json(res, 400, { ok: false, error: link.error, detail: link.detail });
        order.paymentLinkId = link.paymentLinkId;
        order.provider = "payos";
        writeJson(ORDERS_FILE, orders);
        return json(res, 200, { ok: true, checkoutUrl: link.checkoutUrl, qrCode: link.qrCode });
      } catch (e) {
        return json(res, 502, { ok: false, error: "Không gọi được PayOS: " + e.message });
      }
    }

    if (pathname === "/api/payos/webhook" && req.method === "POST") {
      const body = await readBody(req, 60 * 1024);
      const data = body.data || {};
      const signature = body.signature || "";
      if (!payosEnabled()) return json(res, 200, { success: false, error: "PayOS chưa cấu hình" });
      const expected = payosSign(data);
      if (!safeEqual(expected, signature)) {
        console.warn("[PayOS] webhook sai chữ ký");
        return json(res, 200, { success: false, error: "Sai chữ ký" });
      }
      const orders = readJson(ORDERS_FILE, []);
      const orderCode = String(data.orderCode || "");
      const desc = String(data.description || "");
      const order = orders.find((o) => String(o.code).replace(/\D/g, "").slice(-9) === orderCode || o.code === desc);
      if (order && (body.code === "00" || data.code === "00")) {
        order.paymentStatus = "paid";
        order.paidAt = new Date().toISOString();
        order.paymentRef = data.reference || "";
        if (order.status === "pending") order.status = "processing";
        writeJson(ORDERS_FILE, orders);
        console.log("[PayOS] đơn", order.code, "đã thanh toán");
      }
      return json(res, 200, { success: true });
    }

    const deleteMatch = pathname.match(/^\/api\/orders\/([A-Za-z0-9]+)$/);
    if (deleteMatch && req.method === "DELETE") {
      const s = getSession(req, "ts_admin");
      if (!s) return json(res, 401, { ok: false, error: "Chưa đăng nhập" });
      const orders = readJson(ORDERS_FILE, []);
      const next = orders.filter((o) => o.code !== deleteMatch[1]);
      if (next.length === orders.length) return json(res, 404, { ok: false, error: "Không tìm thấy đơn." });
      writeJson(ORDERS_FILE, next);
      return json(res, 200, { ok: true });
    }

    if (pathname.startsWith("/api/")) return json(res, 404, { ok: false, error: "API không tồn tại" });

    /* --- File tĩnh --- */
    return serveStatic(req, res, pathname);
  } catch (e) {
    const msg = e.message === "BAD_JSON" ? "Dữ liệu gửi lên không hợp lệ." : e.message === "PAYLOAD_TOO_LARGE" ? "Dữ liệu quá lớn." : "Lỗi máy chủ.";
    return json(res, 400, { ok: false, error: msg });
  }
});

bootstrapAuth();
server.listen(PORT, () => {
  console.log("");
  console.log("  TINSCAN đang chạy:  http://localhost:" + PORT);
  console.log("  Trang quản trị   :  http://localhost:" + PORT + "/admin.html");
  console.log("  PayOS            :  " + (payosEnabled() ? "đã cấu hình" : "chưa cấu hình (.env)"));
  console.log("  Zalo OA          :  " + (ZALO.token && ZALO.userId ? "đã cấu hình" : "chưa cấu hình (đơn vẫn lưu vào data/orders.json)"));
  console.log("");
});
