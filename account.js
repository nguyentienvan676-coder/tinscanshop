/* =========================================================
   TINSCAN — Tài khoản khách hàng (đăng ký / đăng nhập / đơn của tôi)
   ========================================================= */
(function () {
  "use strict";

  var el = {
    auth: document.querySelector("[data-auth-view]"),
    account: document.querySelector("[data-account-view]"),
    loginForm: document.querySelector("[data-login-form]"),
    registerForm: document.querySelector("[data-register-form]"),
    loginError: document.querySelector("[data-login-error]"),
    registerError: document.querySelector("[data-register-error]"),
    logout: document.querySelector("[data-logout]"),
    refresh: document.querySelector("[data-refresh]"),
    name: document.querySelector("[data-account-name]"),
    phone: document.querySelector("[data-account-phone]"),
    orders: document.querySelector("[data-orders]"),
    empty: document.querySelector("[data-empty]"),
    statTotal: document.querySelector("[data-stat-total]"),
    statActive: document.querySelector("[data-stat-active]"),
    statDone: document.querySelector("[data-stat-done]"),
    statSpent: document.querySelector("[data-stat-spent]")
  };

  var STATUS = {
    pending: { label: "Chờ xác nhận", cls: "st-pending" },
    processing: { label: "Đang chạy", cls: "st-processing" },
    done: { label: "Hoàn thành", cls: "st-done" },
    cancel: { label: "Đã huỷ", cls: "st-cancel" }
  };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function money(n) { return Number(n || 0).toLocaleString("vi-VN") + "đ"; }
  function num(n) { return Number(n || 0).toLocaleString("vi-VN"); }
  function when(iso) {
    var d = new Date(iso);
    return isNaN(d) ? "" : d.toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" });
  }

  async function api(method, url, body) {
    var opt = { method: method, credentials: "same-origin", headers: {} };
    if (body) {
      opt.headers["Content-Type"] = "application/json";
      opt.body = JSON.stringify(body);
    }
    var res = await fetch(url, opt);
    var data = {};
    try { data = await res.json(); } catch (e) {}
    if (!res.ok) {
      var err = new Error(data.error || "Lỗi kết nối máy chủ");
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function showAuth() {
    el.auth.classList.remove("hidden");
    el.account.classList.add("hidden");
  }

  function showAccount(user) {
    el.auth.classList.add("hidden");
    el.account.classList.remove("hidden");
    el.name.textContent = user.name || "bạn";
    el.phone.textContent = user.phone || "";
    loadOrders();
  }

  function errorIn(node, msg) {
    node.textContent = msg;
    node.classList.toggle("hidden", !msg);
  }

  /* ---------------- Đăng nhập ---------------- */
  el.loginForm.addEventListener("submit", async function (e) {
    e.preventDefault();
    var phone = el.loginForm.phone.value.trim();
    var password = el.loginForm.password.value;
    if (!phone || !password) return errorIn(el.loginError, "Nhập số điện thoại và mật khẩu.");
    var btn = el.loginForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = "Đang kiểm tra…";
    try {
      var out = await api("POST", "/api/user/login", { phone: phone, password: password });
      errorIn(el.loginError, "");
      showAccount(out.user);
    } catch (err) {
      errorIn(el.loginError, err.status === 401 ? "Sai số điện thoại hoặc mật khẩu." : err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = "Đăng nhập";
    }
  });

  /* ---------------- Đăng ký ---------------- */
  el.registerForm.addEventListener("submit", async function (e) {
    e.preventDefault();
    var name = el.registerForm.name.value.trim();
    var phone = el.registerForm.phone.value.trim();
    var password = el.registerForm.password.value;
    if (!name || !phone || !password) return errorIn(el.registerError, "Điền đủ họ tên, số điện thoại và mật khẩu.");
    if (!/^0\d{9,10}$/.test(phone.replace(/[\s.-]/g, ""))) return errorIn(el.registerError, "Số điện thoại chưa đúng (VD: 0969765548).");
    if (password.length < 6) return errorIn(el.registerError, "Mật khẩu cần ít nhất 6 ký tự.");
    var btn = el.registerForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = "Đang tạo…";
    try {
      var out = await api("POST", "/api/user/register", { name: name, phone: phone, password: password });
      errorIn(el.registerError, "");
      showAccount(out.user);
    } catch (err) {
      errorIn(el.registerError, err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = "Tạo tài khoản";
    }
  });

  el.logout.addEventListener("click", async function () {
    try { await api("POST", "/api/user/logout"); } catch (e) {}
    el.orders.innerHTML = "";
    showAuth();
    errorIn(el.loginError, "");
  });

  el.refresh.addEventListener("click", loadOrders);

  /* ---------------- Đơn của tôi ---------------- */
  async function loadOrders() {
    try {
      var data = await api("GET", "/api/user/orders");
      var list = data.orders || [];
      el.statTotal.textContent = num(list.length);
      el.statActive.textContent = num(list.filter(function (o) { return o.status === "pending" || o.status === "processing"; }).length);
      el.statDone.textContent = num(list.filter(function (o) { return o.status === "done"; }).length);
      el.statSpent.textContent = money(
        list.filter(function (o) { return o.status !== "cancel"; }).reduce(function (a, o) { return a + Number(o.total || 0); }, 0)
      );

      if (!list.length) {
        el.orders.innerHTML = "";
        el.empty.classList.remove("hidden");
        return;
      }
      el.empty.classList.add("hidden");
      el.orders.innerHTML = list
        .map(function (o) {
          var st = STATUS[o.status] || STATUS.pending;
          var items = (o.items || [])
            .map(function (it) {
              return '<div class="acct-line"><span>' + esc(it.name) + " <small>× " + num(it.qty) + "</small></span><span>" + money(it.price) + "</span></div>";
            })
            .join("");
          return (
            '<article class="acct-order">' +
              '<div class="acct-order-head">' +
                "<div><b>" + esc(o.code) + '</b><div class="when">' + esc(when(o.createdAt)) + "</div></div>" +
                '<span class="status-pill ' + st.cls + '">' + st.label + "</span>" +
              "</div>" +
              items +
              '<div class="acct-order-foot"><span class="muted" style="font-size:.78rem">Link: ' + esc(o.link) + "</span><b>" + money(o.total) + "</b></div>" +
            "</article>"
          );
        })
        .join("");
    } catch (err) {
      if (err.status === 401) return showAuth();
      el.orders.innerHTML = '<p class="muted">Không tải được đơn hàng: ' + esc(err.message) + "</p>";
    }
  }

  /* ---------------- Khởi động ---------------- */
  (async function boot() {
    try {
      var me = await api("GET", "/api/user/me");
      showAccount(me.user);
    } catch (e) {
      showAuth();
    }
  })();
})();
