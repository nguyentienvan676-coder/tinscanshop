/* =========================================================
   TINSCAN — Trang quản trị: đăng nhập + quản lý đơn hàng
   ========================================================= */
(function () {
  "use strict";

  var state = { orders: [], filter: "all", q: "" };

  var el = {
    loginView: document.querySelector("[data-login-view]"),
    dashView: document.querySelector("[data-dash-view]"),
    loginForm: document.querySelector("[data-login-form]"),
    loginError: document.querySelector("[data-login-error]"),
    logout: document.querySelector("[data-logout]"),
    userLine: document.querySelector("[data-user-line]"),
    body: document.querySelector("[data-orders-body]"),
    empty: document.querySelector("[data-empty]"),
    wrap: document.querySelector("[data-orders-wrap]"),
    search: document.querySelector("[data-search]"),
    filters: document.querySelector("[data-status-filters]"),
    refresh: document.querySelector("[data-refresh]"),
    togglePassword: document.querySelector("[data-toggle-password]"),
    passwordForm: document.querySelector("[data-password-form]"),
    passwordError: document.querySelector("[data-password-error]"),
    statTotal: document.querySelector("[data-stat-total]"),
    statPending: document.querySelector("[data-stat-pending]"),
    statRevenue: document.querySelector("[data-stat-revenue]"),
    statToday: document.querySelector("[data-stat-today]")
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
  function money(n) {
    return Number(n || 0).toLocaleString("vi-VN") + "đ";
  }
  function num(n) {
    return Number(n || 0).toLocaleString("vi-VN");
  }
  function when(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return "";
    return d.toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });
  }

  async function api(method, url, body) {
    var opt = { method: method, credentials: "same-origin", headers: {} };
    if (body) {
      opt.headers["Content-Type"] = "application/json";
      opt.body = JSON.stringify(body);
    }
    var res = await fetch(url, opt);
    var data = {};
    try { data = await res.json(); } catch (e) { data = {}; }
    if (!res.ok) {
      var err = new Error(data.error || "Lỗi kết nối máy chủ");
      err.status = res.status;
      throw err;
    }
    return data;
  }

  /* ---------------- Đăng nhập ---------------- */
  function showLogin(msg) {
    el.loginView.classList.remove("hidden");
    el.dashView.classList.add("hidden");
    el.logout.classList.add("hidden");
    if (msg) {
      el.loginError.textContent = msg;
      el.loginError.classList.remove("hidden");
    }
    var p = document.getElementById("password");
    if (p) p.focus();
  }

  function showDash(user) {
    el.loginView.classList.add("hidden");
    el.dashView.classList.remove("hidden");
    el.logout.classList.remove("hidden");
    el.loginError.classList.add("hidden");
    el.userLine.textContent = "Đang đăng nhập: " + user;
    loadOrders();
  }

  el.loginForm.addEventListener("submit", async function (e) {
    e.preventDefault();
    var user = el.loginForm.user.value.trim();
    var password = el.loginForm.password.value;
    if (!user || !password) {
      el.loginError.textContent = "Nhập đủ tên đăng nhập và mật khẩu.";
      el.loginError.classList.remove("hidden");
      return;
    }
    var btn = el.loginForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = "Đang kiểm tra…";
    try {
      await api("POST", "/api/login", { user: user, password: password });
      showDash(user);
    } catch (err) {
      el.loginError.textContent =
        err.status === 429 ? err.message : err.status === 401 ? "Sai tên đăng nhập hoặc mật khẩu." : err.message;
      el.loginError.classList.remove("hidden");
    } finally {
      btn.disabled = false;
      btn.textContent = "Đăng nhập";
    }
  });

  el.logout.addEventListener("click", async function () {
    try { await api("POST", "/api/logout"); } catch (e) {}
    state.orders = [];
    showLogin("Đã đăng xuất.");
  });

  /* ---------------- Đơn hàng ---------------- */
  async function loadOrders() {
    try {
      var data = await api("GET", "/api/orders");
      state.orders = data.orders || [];
      render();
    } catch (err) {
      if (err.status === 401) return showLogin("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.");
      el.body.innerHTML = '<tr><td colspan="6" style="color:#fca5a5">Không tải được đơn hàng: ' + esc(err.message) + "</td></tr>";
    }
  }

  function render() {
    var list = state.orders.filter(function (o) {
      var okStatus = state.filter === "all" || o.status === state.filter;
      if (!okStatus) return false;
      if (!state.q) return true;
      var hay = [o.code, o.name, o.phone, o.link, o.note].join(" ").toLowerCase();
      return hay.indexOf(state.q.toLowerCase()) !== -1;
    });

    // Thống kê trên toàn bộ đơn
    var rev = state.orders
      .filter(function (o) { return o.status === "done" || o.status === "processing"; })
      .reduce(function (a, o) { return a + Number(o.total || 0); }, 0);
    var today = new Date().toDateString();
    el.statTotal.textContent = num(state.orders.length);
    el.statPending.textContent = num(state.orders.filter(function (o) { return o.status === "pending"; }).length);
    el.statRevenue.textContent = money(rev);
    el.statToday.textContent = num(
      state.orders.filter(function (o) { return new Date(o.createdAt).toDateString() === today; }).length
    );

    if (!list.length) {
      el.body.innerHTML = "";
      el.wrap.classList.add("hidden");
      el.empty.classList.remove("hidden");
      el.empty.textContent = state.orders.length ? "Không có đơn khớp bộ lọc." : "Chưa có đơn hàng nào.";
      return;
    }
    el.wrap.classList.remove("hidden");
    el.empty.classList.add("hidden");

    el.body.innerHTML = list
      .map(function (o) {
        var st = STATUS[o.status] || STATUS.pending;
        var items = (o.items || [])
          .map(function (it) {
            return "<div>" + esc(it.name) + " <small>× " + num(it.qty) + "</small></div>";
          })
          .join("");
        return (
          "<tr>" +
            '<td><div class="code">' + esc(o.code) + '</div><div class="when">' + esc(when(o.createdAt)) + "</div></td>" +
            '<td class="cust"><b>' + esc(o.name) + "</b><span>" + esc(o.phone) + (o.email ? " · " + esc(o.email) : "") + "</span>" +
              (o.note ? '<div class="when">📝 ' + esc(o.note) + "</div>" : "") +
              '<span class="link-line" title="' + esc(o.link) + '">' + esc(o.link) + "</span></td>" +
            '<td class="svc">' + items + (o.payment ? '<div class="when">TT: ' + esc(o.payment) + "</div>" : "") + "</td>" +
            '<td class="amount">' + money(o.total) +
              (o.payment === "bank"
                ? '<div class="pay-badge ' + (o.paymentStatus === "paid" ? "pay-paid" : o.paymentStatus === "declared" ? "pay-declared" : "pay-unpaid") + '">' +
                  (o.paymentStatus === "paid" ? "Đã nhận tiền" : o.paymentStatus === "declared" ? "Khách báo đã CK" : "Chưa CK") + "</div>" +
                  (o.paymentStatus !== "paid" ? '<button class="qr-copy" type="button" data-paid="' + esc(o.code) + '">Xác nhận đã nhận</button>' : "")
                : '<div class="pay-badge pay-paid">' + esc(o.payment || "") + "</div>") +
            "</td>" +
            "<td><select class=\"status-select\" data-status-code=\"" + esc(o.code) + "\">" +
              Object.keys(STATUS).map(function (k) {
                return '<option value="' + k + '"' + (o.status === k ? " selected" : "") + ">" + STATUS[k].label + "</option>";
              }).join("") +
            "</select></td>" +
            '<td><button class="icon-btn" type="button" data-del="' + esc(o.code) + '" title="Xoá đơn">' +
              '<svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg></button></td>' +
          "</tr>"
        );
      })
      .join("");
  }

  el.body.addEventListener("change", async function (e) {
    var sel = e.target.closest("[data-status-code]");
    if (!sel) return;
    var code = sel.getAttribute("data-status-code");
    sel.disabled = true;
    try {
      await api("POST", "/api/orders/" + encodeURIComponent(code) + "/status", { status: sel.value });
      var o = state.orders.filter(function (x) { return x.code === code; })[0];
      if (o) o.status = sel.value;
      render();
    } catch (err) {
      alert("Không cập nhật được: " + err.message);
    } finally {
      sel.disabled = false;
    }
  });

  el.body.addEventListener("click", async function (e) {
    var btn = e.target.closest("[data-del]");
    if (!btn) return;
    var code = btn.getAttribute("data-del");
    if (!confirm("Xoá đơn " + code + "? Không khôi phục được.")) return;
    try {
      await api("DELETE", "/api/orders/" + encodeURIComponent(code));
      state.orders = state.orders.filter(function (o) { return o.code !== code; });
      render();
    } catch (err) {
      alert("Không xoá được: " + err.message);
    }
  });

  el.body.addEventListener("click", async function (e) {
    var btn = e.target.closest("[data-paid]");
    if (!btn) return;
    var code = btn.getAttribute("data-paid");
    btn.disabled = true;
    try {
      await api("POST", "/api/orders/" + encodeURIComponent(code) + "/paid");
      var o = state.orders.filter(function (x) { return x.code === code; })[0];
      if (o) { o.paymentStatus = "paid"; if (o.status === "pending") o.status = "processing"; }
      render();
    } catch (err) {
      alert("Không xác nhận được: " + err.message);
      btn.disabled = false;
    }
  });

  el.filters.addEventListener("click", function (e) {
    var chip = e.target.closest("[data-status]");
    if (!chip) return;
    state.filter = chip.getAttribute("data-status");
    el.filters.querySelectorAll(".chip").forEach(function (c) { c.classList.toggle("active", c === chip); });
    render();
  });

  el.search.addEventListener("input", function () {
    state.q = el.search.value.trim();
    render();
  });

  el.refresh.addEventListener("click", loadOrders);

  /* ---------------- Đổi mật khẩu ---------------- */
  el.togglePassword.addEventListener("click", function () {
    el.passwordForm.classList.toggle("hidden");
  });

  el.passwordForm.addEventListener("submit", async function (e) {
    e.preventDefault();
    var current = el.passwordForm.current.value;
    var next = el.passwordForm.next.value;
    el.passwordError.classList.add("hidden");
    try {
      await api("POST", "/api/password", { current: current, next: next });
      el.passwordForm.reset();
      el.passwordForm.classList.add("hidden");
      alert("Đã đổi mật khẩu. Vui lòng đăng nhập lại.");
      showLogin("Mật khẩu đã được đổi, hãy đăng nhập lại.");
    } catch (err) {
      el.passwordError.textContent = err.message;
      el.passwordError.classList.remove("hidden");
    }
  });

  /* ---------------- Khởi động ---------------- */
  (async function boot() {
    try {
      var me = await api("GET", "/api/me");
      showDash(me.user);
    } catch (e) {
      showLogin("");
    }
  })();
})();
