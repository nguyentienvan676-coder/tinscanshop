/* =========================================================
   TINSCAN VN — Logic dùng chung (giỏ hàng, render, form)
   ========================================================= */
(function () {
  "use strict";

  var DATA = window.TINSCAN || { services: [], platforms: [] };
  var CFG = window.TINSCAN_CONFIG || {};

  function cfg(key, fallback) {
    var v = CFG[key];
    return v === undefined || v === null || v === "" ? fallback : v;
  }
  function zaloLink(text) {
    var base = cfg("zaloOa", "https://zalo.me/" + cfg("zaloPhone", ""));
    return base;
  }
  var CART_KEY = "tinscan_cart";
  var ORDER_KEY = "tinscan_orders";

  /* ---------------- Helpers ---------------- */
  function fmt(n) {
    return Number(n).toLocaleString("vi-VN") + "đ";
  }
  function fmtNum(n) {
    return Number(n).toLocaleString("vi-VN");
  }
  function byId(id) {
    return DATA.services.filter(function (s) { return s.id === id; })[0];
  }
  function platformOf(id) {
    return DATA.platforms.filter(function (p) { return p.id === id; })[0] || { name: id, mono: "?", color: "#8ea0c8" };
  }
  function esc(str) {
    return String(str).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* ---------------- Monogram icon ---------------- */
  function monoIcon(platformId, cls) {
    var p = platformOf(platformId);
    return (
      '<div class="svc-icon mono ' + (cls || "") + '" style="color:' + p.color + ';border-color:' + p.color + '33;background:' + p.color + '14">' +
      "<span>" + esc(p.mono) + "</span></div>"
    );
  }

  /* ---------------- Cart storage ---------------- */
  function getCart() {
    try {
      var raw = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
      if (!Array.isArray(raw)) return [];
      return raw.filter(function (it) { return it && byId(it.id) && it.qty > 0; });
    } catch (e) {
      return [];
    }
  }
  function saveCart(cart) {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
    renderBadge();
  }
  function addToCart(id, qty) {
    var svc = byId(id);
    if (!svc) return;
    var cart = getCart();
    var found = cart.filter(function (it) { return it.id === id; })[0];
    var q = Math.max(svc.minQty, Math.round(Number(qty) || svc.minQty));
    if (found) {
      found.qty += q;
    } else {
      cart.push({ id: id, qty: q });
    }
    saveCart(cart);
    toast("Đã thêm vào giỏ: " + svc.name);
  }
  function setQty(id, qty) {
    var cart = getCart();
    var svc = byId(id);
    cart.forEach(function (it) {
      if (it.id === id) it.qty = Math.max(svc.minQty, Math.round(qty) || svc.minQty);
    });
    saveCart(cart);
  }
  function removeItem(id) {
    saveCart(getCart().filter(function (it) { return it.id !== id; }));
  }
  function cartCount() {
    return getCart().reduce(function (a, it) { return a + 1; }, 0);
  }
  function cartLineTotal(it) {
    var svc = byId(it.id);
    return (svc.pricePer1000 / 1000) * it.qty;
  }
  function cartTotal() {
    return getCart().reduce(function (a, it) { return a + cartLineTotal(it); }, 0);
  }

  function renderBadge() {
    document.querySelectorAll("[data-cart-badge]").forEach(function (el) {
      var n = cartCount();
      el.textContent = n;
      el.style.display = n ? "grid" : "none";
    });
  }

  /* ---------------- Toast ---------------- */
  function toast(msg) {
    var wrap = document.querySelector(".toast-wrap");
    if (!wrap) {
      wrap = document.createElement("div");
      wrap.className = "toast-wrap";
      document.body.appendChild(wrap);
    }
    var t = document.createElement("div");
    t.className = "toast";
    t.innerHTML =
      '<svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg><span>' + esc(msg) + "</span>";
    wrap.appendChild(t);
    setTimeout(function () {
      t.style.transition = "opacity .3s, transform .3s";
      t.style.opacity = "0";
      t.style.transform = "translateY(8px)";
      setTimeout(function () { t.remove(); }, 320);
    }, 2400);
  }

  /* ---------------- Service card ---------------- */
  function serviceCard(svc) {
    var p = platformOf(svc.platform);
    return (
      '<article class="svc-card">' +
      (svc.hot ? '<span class="badge-hot">Bán chạy</span>' : "") +
      '<div class="svc-top">' + monoIcon(svc.platform) +
      '<div><div class="svc-platform">' + esc(p.name) + "</div></div></div>" +
      "<h3>" + esc(svc.name) + "</h3>" +
      '<p class="desc">' + esc(svc.short) + "</p>" +
      '<div class="svc-features">' +
      svc.features.map(function (f) { return "<span>" + esc(f) + "</span>"; }).join("") +
      "</div>" +
      '<div class="svc-bottom">' +
      '<div><div class="price">' + fmt(svc.pricePer1000) + ' <small>/ 1.000</small></div></div>' +
      '<div class="svc-meta">Giao: <b>' + esc(svc.delivery) + "</b><br>Tối thiểu: <b>" + fmtNum(svc.minQty) + "</b></div>" +
      "</div>" +
      '<div class="svc-actions" style="display:flex;gap:9px;margin-top:16px">' +
      '<a class="btn btn-primary btn-sm" style="flex:1" href="chi-tiet.html?id=' + encodeURIComponent(svc.id) + '">Xem &amp; đặt</a>' +
      '<button class="btn btn-ghost btn-sm" type="button" data-add="' + esc(svc.id) + '">Thêm nhanh</button>' +
      "</div></article>"
    );
  }

  function bindQuickAdd(root) {
    root.querySelectorAll("[data-add]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var svc = byId(btn.getAttribute("data-add"));
        addToCart(svc.id, svc.minQty);
      });
    });
  }

  /* ---------------- Page: home ---------------- */
  function initHome() {
    var grid = document.querySelector("[data-featured]");
    if (!grid) return;
    var featured = DATA.services.slice().sort(function (a, b) { return b.sold - a.sold; }).slice(0, 6);
    grid.innerHTML = featured.map(serviceCard).join("");
    bindQuickAdd(grid);

    var bars = document.querySelectorAll(".chart-bars div");
    bars.forEach(function (b, i) {
      b.style.animationDelay = i * 60 + "ms";
    });
  }

  /* ---------------- Page: services ---------------- */
  function initServices() {
    var grid = document.querySelector("[data-services]");
    if (!grid) return;
    var filterWrap = document.querySelector("[data-platform-filters]");
    var counter = document.querySelector("[data-result-count]");
    var active = "all";

    var chips = [{ id: "all", name: "Tất cả", mono: "★", color: "#eaf0ff" }].concat(DATA.platforms);
    filterWrap.innerHTML = chips
      .map(function (c) {
        return (
          '<button class="chip' + (c.id === active ? " active" : "") + '" data-filter="' + c.id + '">' +
          "<span>" + esc(c.name) + "</span></button>"
        );
      })
      .join("");

    function draw() {
      var list = DATA.services.filter(function (s) { return active === "all" || s.platform === active; });
      grid.innerHTML = list.map(serviceCard).join("");
      bindQuickAdd(grid);
      if (counter) counter.textContent = list.length + " dịch vụ";
      filterWrap.querySelectorAll(".chip").forEach(function (chip) {
        chip.classList.toggle("active", chip.getAttribute("data-filter") === active);
      });
    }

    filterWrap.addEventListener("click", function (e) {
      var chip = e.target.closest(".chip");
      if (!chip) return;
      active = chip.getAttribute("data-filter");
      draw();
    });

    draw();
  }

  /* ---------------- Price table (trang dịch vụ) ---------------- */
  function renderPriceTable() {
    var table = document.querySelector("[data-price-table]");
    if (!table) return;
    table.innerHTML =
      "<thead><tr><th>Nền tảng</th><th>Dịch vụ</th><th>Đơn giá / 1.000</th><th>Tối thiểu</th><th>Bảo hành</th></tr></thead><tbody>" +
      DATA.services
        .map(function (s) {
          var p = platformOf(s.platform);
          return (
            "<tr><td>" + esc(p.name) + "</td>" +
            '<td><a href="chi-tiet.html?id=' + encodeURIComponent(s.id) + '" style="border-bottom:1px dotted rgba(255,255,255,.3)">' + esc(s.name) + "</a></td>" +
            "<td><b>" + fmt(s.pricePer1000) + "</b></td>" +
            "<td>" + fmtNum(s.minQty) + "</td>" +
            "<td>" + esc(s.warranty) + "</td></tr>"
          );
        })
        .join("") +
      "</tbody>";
  }

  /* ---------------- Page: detail ---------------- */
  function initDetail() {
    var wrap = document.querySelector("[data-detail]");
    if (!wrap) return;

    var params = new URLSearchParams(location.search);
    var svc = byId(params.get("id")) || DATA.services[0];
    var p = platformOf(svc.platform);
    document.title = svc.name + " — TINSCAN VN";

    var qty = svc.packages[1] || svc.minQty;

    function unitPrice(q) {
      return (svc.pricePer1000 / 1000) * q;
    }

    wrap.innerHTML =
      '<div class="detail-main">' +
        '<div class="svc-top" style="margin-bottom:18px">' + monoIcon(svc.platform) +
          '<div><div class="svc-platform">' + esc(p.name) + "</div>" +
          '<h1 style="font-size:clamp(1.5rem,3vw,2rem);letter-spacing:-.8px;line-height:1.2;margin-top:4px">' + esc(svc.name) + "</h1></div></div>" +
        '<p class="muted">' + esc(svc.desc) + "</p>" +
        '<div class="svc-features" style="margin:18px 0 6px">' +
          svc.features.map(function (f) { return "<span>" + esc(f) + "</span>"; }).join("") +
        "</div>" +
        "<h2>Bảng giá theo số lượng</h2>" +
        '<table class="qty-table"><thead><tr><th>Số lượng</th><th>Đơn giá / 1.000</th><th>Thành tiền</th></tr></thead><tbody>' +
          svc.packages.map(function (q) {
            return "<tr><td><b>" + fmtNum(q) + "</b></td><td>" + fmt(svc.pricePer1000) + "</td><td><b>" + fmt(unitPrice(q)) + "</b></td></tr>";
          }).join("") +
        "</tbody></table>" +
        "<h2>Cam kết dịch vụ</h2>" +
        '<ul class="check">' +
          "<li>Không cần cung cấp mật khẩu, chỉ cần link công khai của trang/bài viết.</li>" +
          "<li>" + esc(svc.warranty) + " — bù lượt nếu tụt trong thời gian bảo hành.</li>" +
          "<li>Thời gian hoàn thành dự kiến: " + esc(svc.delivery) + ".</li>" +
          "<li>Hỗ trợ qua Zalo 8h–22h mỗi ngày, kể cả cuối tuần.</li>" +
        "</ul>" +
        "<h2>Lưu ý khi đặt</h2>" +
        '<ul class="check">' +
          "<li>Đặt trang/bài viết ở chế độ <b>công khai</b> trước khi đơn bắt đầu.</li>" +
          "<li>Không đổi tên, ảnh đại diện hoặc xoá bài viết trong lúc đơn đang chạy.</li>" +
          "<li>Với dịch vụ follower, tỉ lệ tụt tự nhiên 1–3% là bình thường và được bù theo chính sách bảo hành.</li>" +
        "</ul>" +
      "</div>" +
      '<aside class="order-box">' +
        '<div class="opt-label">Chọn số lượng</div>' +
        '<div class="qty-options">' +
          svc.packages.map(function (q, i) {
            return '<button type="button" class="qty-opt' + (i === 1 ? " active" : "") + '" data-qty="' + q + '">' +
              "<b>" + fmtNum(q) + "</b><small>" + fmt(unitPrice(q)) + "</small></button>";
          }).join("") +
        "</div>" +
        '<div class="field" style="margin-bottom:16px">' +
          '<label for="customQty">Hoặc nhập số lượng riêng (tối thiểu ' + fmtNum(svc.minQty) + ")</label>" +
          '<input id="customQty" type="number" min="' + svc.minQty + '" step="100" value="' + qty + '">' +
        "</div>" +
        '<div class="price-lg" data-price>' + fmt(unitPrice(qty)) + " <small>tổng cộng</small></div>" +
        "<hr>" +
        '<div class="order-meta">' +
          "<div><span>Đơn giá</span><span>" + fmt(svc.pricePer1000) + " / 1.000</span></div>" +
          "<div><span>Bảo hành</span><span>" + esc(svc.warranty) + "</span></div>" +
          "<div><span>Thời gian</span><span>" + esc(svc.delivery) + "</span></div>" +
          "<div><span>Đã bán</span><span>" + fmtNum(svc.sold) + " đơn</span></div>" +
        "</div>" +
        '<button class="btn btn-primary btn-full" type="button" data-add-detail>Thêm vào giỏ hàng</button>' +
        '<a class="btn btn-ghost btn-full" style="margin-top:10px" href="gio-hang.html">Đi tới giỏ hàng</a>' +
        '<p class="muted" style="font-size:.78rem;margin-top:14px;text-align:center">Thanh toán sau khi đơn được xác nhận. Không cần thẻ.</p>' +
      "</aside>";

    var priceEl = wrap.querySelector("[data-price]");
    var input = wrap.querySelector("#customQty");

    function syncPrice() {
      qty = Math.max(svc.minQty, Math.round(Number(input.value) || svc.minQty));
      input.value = qty;
      priceEl.innerHTML = fmt(unitPrice(qty)) + " <small>tổng cộng</small>";
    }

    wrap.querySelectorAll(".qty-opt").forEach(function (btn) {
      btn.addEventListener("click", function () {
        wrap.querySelectorAll(".qty-opt").forEach(function (b) { b.classList.remove("active"); });
        btn.classList.add("active");
        input.value = btn.getAttribute("data-qty");
        syncPrice();
      });
    });
    input.addEventListener("input", function () {
      wrap.querySelectorAll(".qty-opt").forEach(function (b) {
        b.classList.toggle("active", Number(b.getAttribute("data-qty")) === Number(input.value));
      });
      syncPrice();
    });
    wrap.querySelector("[data-add-detail]").addEventListener("click", function () {
      addToCart(svc.id, qty);
    });

    // Dịch vụ liên quan
    var rel = document.querySelector("[data-related]");
    if (rel) {
      rel.innerHTML = DATA.services
        .filter(function (s) { return s.id !== svc.id; })
        .slice(0, 3)
        .map(serviceCard)
        .join("");
      bindQuickAdd(rel);
    }
  }

  /* ---------------- Page: cart ---------------- */
  function initCart() {
    var list = document.querySelector("[data-cart-list]");
    if (!list) return;

    function draw() {
      var cart = getCart();
      if (!cart.length) {
        list.innerHTML =
          '<div class="empty-state">' +
          '<svg viewBox="0 0 24 24"><path d="M6 6h15l-1.6 9H7.6L6 6z"/><circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M3 3h2l1 3"/></svg>' +
          "<p>Giỏ hàng đang trống.</p>" +
          '<a class="btn btn-primary btn-sm mt-24" href="dich-vu.html">Chọn dịch vụ</a>' +
          "</div>";
        renderSummary(0);
        return;
      }

      list.innerHTML = cart
        .map(function (it) {
          var svc = byId(it.id);
          var p = platformOf(svc.platform);
          return (
            '<div class="cart-item">' +
              monoIcon(svc.platform) +
              "<div><h4>" + esc(svc.name) + "</h4><small>" + esc(p.name) + " • " + fmt(svc.pricePer1000) + " / 1.000</small></div>" +
              '<div class="qty-control">' +
                '<button type="button" data-minus="' + esc(it.id) + '" aria-label="Giảm">−</button>' +
                '<input type="number" value="' + it.qty + '" min="' + svc.minQty + '" step="100" data-qty-input="' + esc(it.id) + '">' +
                '<button type="button" data-plus="' + esc(it.id) + '" aria-label="Tăng">+</button>' +
              "</div>" +
              '<div class="line-price">' + fmt(cartLineTotal(it)) + "</div>" +
              '<button class="icon-btn" type="button" data-remove="' + esc(it.id) + '" aria-label="Xoá">' +
                '<svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>' +
              "</button>" +
            "</div>"
          );
        })
        .join("");

      renderSummary(cartTotal());

      list.querySelectorAll("[data-plus]").forEach(function (b) {
        b.addEventListener("click", function () {
          var id = b.getAttribute("data-plus");
          var it = getCart().filter(function (x) { return x.id === id; })[0];
          setQty(id, it.qty + 100);
          draw();
        });
      });
      list.querySelectorAll("[data-minus]").forEach(function (b) {
        b.addEventListener("click", function () {
          var id = b.getAttribute("data-minus");
          var it = getCart().filter(function (x) { return x.id === id; })[0];
          setQty(id, it.qty - 100);
          draw();
        });
      });
      list.querySelectorAll("[data-qty-input]").forEach(function (inp) {
        inp.addEventListener("change", function () {
          setQty(inp.getAttribute("data-qty-input"), inp.value);
          draw();
        });
      });
      list.querySelectorAll("[data-remove]").forEach(function (b) {
        b.addEventListener("click", function () {
          removeItem(b.getAttribute("data-remove"));
          toast("Đã xoá khỏi giỏ hàng");
          draw();
        });
      });
    }

    function renderSummary(total) {
      var box = document.querySelector("[data-cart-summary]");
      if (!box) return;
      var checkoutBtn = document.querySelector("[data-go-checkout]");
      box.innerHTML =
        '<h3>Tóm tắt đơn</h3>' +
        '<div class="summary-row"><span>Số dịch vụ</span><span>' + cartCount() + "</span></div>" +
        '<div class="summary-row"><span>Phí xử lý</span><span>Miễn phí</span></div>' +
        '<div class="summary-row"><span>VAT</span><span>Đã bao gồm</span></div>' +
        '<div class="summary-row total"><span>Tổng cộng</span><span>' + fmt(total) + "</span></div>" +
        '<div class="notice" style="margin-bottom:16px"><svg viewBox="0 0 24 24"><path d="M12 9v4m0 4h.01M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>' +
          "<span>Đây là bản demo giao diện. Chưa kết nối cổng thanh toán thật.</span></div>" +
        '<a class="btn btn-primary btn-full" href="thanh-toan.html">Tiến hành đặt hàng</a>';
      if (checkoutBtn) checkoutBtn.classList.toggle("hidden", !cartCount());
    }

    document.querySelectorAll("[data-clear-cart]").forEach(function (b) {
      b.addEventListener("click", function () {
        saveCart([]);
        toast("Đã xoá toàn bộ giỏ hàng");
        draw();
      });
    });

    draw();
  }

  /* ---------------- Page: checkout ---------------- */
  async function initCheckout() {
    var form = document.querySelector("[data-checkout-form]");
    if (!form) return;

    // Hỏi server xem cổng thanh toán đã cấu hình chưa
    var payosOn = false;
    try {
      var pcfg = await fetch("/api/pay/config", { credentials: "same-origin" });
      var pj = await pcfg.json();
      payosOn = !!pj.payos;
    } catch (e) { payosOn = false; }

    // Quay về từ cổng thanh toán
    var q = new URLSearchParams(location.search);
    if (q.get("pay")) {
      toast(q.get("pay") === "return" ? "Đã quay về từ PayOS — chờ xác nhận thanh toán" : "Bạn đã huỷ thanh toán");
    }

    var summary = document.querySelector("[data-checkout-summary]");
    var cart = getCart();
    var total = cartTotal();

    if (!cart.length) {
      document.querySelector("[data-checkout-body]").innerHTML =
        '<div class="empty-state"><p>Chưa có dịch vụ nào trong giỏ hàng.</p>' +
        '<a class="btn btn-primary btn-sm mt-24" href="dich-vu.html">Chọn dịch vụ</a></div>';
      return;
    }

    summary.innerHTML =
      cart
        .map(function (it) {
          var svc = byId(it.id);
          return (
            '<div class="summary-row" style="align-items:flex-start">' +
            "<span>" + esc(svc.name) + "<br><small>" + fmtNum(it.qty) + " lượt</small></span>" +
            "<span><b>" + fmt(cartLineTotal(it)) + "</b></span></div>"
          );
        })
        .join("") +
      '<div class="summary-row" style="border-top:1px dashed rgba(255,255,255,.16);padding-top:12px"><span>Phí xử lý</span><span>Miễn phí</span></div>' +
      '<div class="summary-row total"><span>Tổng cộng</span><span>' + fmt(total) + "</span></div>";

    form.querySelectorAll(".pay-opt").forEach(function (opt) {
      opt.addEventListener("click", function () {
        form.querySelectorAll(".pay-opt").forEach(function (o) { o.classList.remove("active"); });
        opt.classList.add("active");
        opt.querySelector("input").checked = true;
      });
    });

    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      var data = new FormData(form);
      var name = (data.get("name") || "").toString().trim();
      var phone = (data.get("phone") || "").toString().trim();
      var link = (data.get("link") || "").toString().trim();

      ["name", "phone", "link"].forEach(function (k) {
        var el = form.querySelector('[name="' + k + '"]');
        el.style.borderColor = "";
        if (!String(data.get(k) || "").trim()) el.style.borderColor = "#f87171";
      });
      if (!name || !phone || !link) {
        toast("Vui lòng điền tên, số điện thoại và link cần tăng");
        return;
      }
      if (!/^0\d{9,10}$/.test(phone.replace(/\s/g, ""))) {
        form.querySelector('[name="phone"]').style.borderColor = "#f87171";
        toast("Số điện thoại chưa đúng định dạng (VD: 0969765548)");
        return;
      }

      var items = cart.map(function (it) {
        var svc = byId(it.id);
        return { id: it.id, name: svc.name, qty: it.qty, price: cartLineTotal(it) };
      });

      var order = {
        code: cfg("orderPrefix", "TS") + Date.now().toString().slice(-8),
        name: name,
        phone: phone,
        email: (data.get("email") || "").toString(),
        link: link,
        note: (data.get("note") || "").toString(),
        payment: (data.get("payment") || "bank").toString(),
        items: items,
        total: total,
        status: "pending",
        createdAt: new Date().toISOString()
      };

      var rows = items
        .map(function (it) {
          return "<div><span>" + esc(it.name) + " (" + fmtNum(it.qty) + ")</span><span>" + fmt(it.price) + "</span></div>";
        })
        .join("");

      var submitBtn = form.querySelector('button[type="submit"]');
      var btnLabel = submitBtn ? submitBtn.innerHTML : "";
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Đang gửi đơn...";
      }

      var serverOk = false;
      var zaloSent = false;
      var serverNote = "";

      if (location.protocol === "http:" || location.protocol === "https:") {
        try {
          var res = await fetch("/api/orders", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: order.name,
              phone: order.phone,
              email: order.email,
              link: order.link,
              note: order.note,
              payment: order.payment,
              items: items,
              total: order.total
            })
          });
          var out = await res.json().catch(function () { return {}; });
          if (!res.ok || !out.ok) throw new Error(out.error || "Máy chủ từ chối đơn");
          serverOk = true;
          zaloSent = !!out.zaloSent;
          serverNote = out.zaloReason || "";
          if (out.code) order.code = out.code;
        } catch (err) {
          serverNote = err.message;
        }
      } else {
        serverNote = "trang đang mở trực tiếp (file://) nên không gọi được server";
      }

      try {
        var local = JSON.parse(localStorage.getItem(ORDER_KEY) || "[]");
        local.push(order);
        localStorage.setItem(ORDER_KEY, JSON.stringify(local.slice(-50)));
      } catch (e) { /* bỏ qua */ }

      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = btnLabel;
      }

      var message = orderMessage(order);

      // Khối QR chuyển khoản (VietQR) nếu chọn thanh toán ngân hàng
      var qrBlock = payosOn
        ? '<button class="btn btn-primary btn-full" type="button" data-payos style="margin-bottom:12px">Thanh toán online (PayOS)</button>'
        : "";
      var bank = CFG.bank || {};
      if (order.payment === "bank") {
        var acc = String(bank.accountNumber || "").replace(/[^0-9A-Za-z]/g, "");
        if (acc === "0123456789" || !acc) {
          qrBlock +=
            '<div class="notice" style="margin-bottom:12px"><svg viewBox="0 0 24 24"><path d="M12 9v4m0 4h.01M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>' +
            "<span>Chưa điền số tài khoản thật trong <code>config.js</code> (mục <code>bank</code>) — QR bên dưới chỉ là mẫu.</span></div>";
        }
        if (bank.bankId && acc) {
          var qrUrl =
            "https://img.vietqr.io/image/" + encodeURIComponent(bank.bankId) + "-" + encodeURIComponent(acc) + "-compact2.svg" +
            "?amount=" + Math.round(total) +
            "&addInfo=" + encodeURIComponent(order.code) +
            "&accountName=" + encodeURIComponent(bank.accountName || "");
          qrBlock +=
            '<div class="pay-qr">' +
              '<img src="' + esc(qrUrl) + '" alt="QR chuyển khoản ' + esc(order.code) + '" loading="lazy">' +
              '<div class="qr-info">' +
                '<div class="qr-row"><span class="k">Ngân hàng:</span><b>' + esc(bank.displayName || bank.bankId) + "</b></div>" +
                '<div class="qr-row"><span class="k">Số TK:</span><b>' + esc(bank.accountNumber) + "</b>" +
                  '<button class="qr-copy" type="button" data-copy-stk>Copy</button></div>' +
                '<div class="qr-row"><span class="k">Chủ TK:</span><b>' + esc(bank.accountName || "") + "</b></div>" +
                '<div class="qr-row"><span class="k">Số tiền:</span><b>' + fmt(total) + "</b></div>" +
                '<div class="qr-row"><span class="k">Nội dung CK:</span><b>' + esc(order.code) + "</b>" +
                  '<button class="qr-copy" type="button" data-copy-info>Copy</button></div>' +
                '<div class="qr-row"><span class="k">Quét QR hoặc chuyển khoản đúng nội dung để shop đối soát tự động.</span></div>' +
              "</div>" +
            "</div>" +
            '<button class="btn btn-ghost btn-full" type="button" data-paid-intent style="margin-bottom:10px">Tôi đã chuyển khoản</button>';
        } else {
          qrBlock +=
            '<div class="notice" style="margin-bottom:16px"><svg viewBox="0 0 24 24"><path d="M12 9v4m0 4h.01M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>' +
            "<span>Chưa cấu hình tài khoản nhận tiền trong <code>assets/js/config.js</code> → mục <code>bank</code>.</span></div>";
        }
      }

      var statusHtml = serverOk && zaloSent
        ? '<span style="color:#6ee7b7">Đã gửi Zalo cho shop</span>'
        : serverOk
          ? '<span style="color:#fbbf24">Đã lưu — Zalo chưa gửi</span>'
          : '<span style="color:#fbbf24">Chưa kết nối server</span>';
      var statusNote = serverOk && zaloSent
        ? "Đơn đã lưu vào hệ thống và báo Zalo cho shop ngay."
        : serverOk
          ? "Đơn đã lưu trên hệ thống, nhưng Zalo tự động chưa gửi được" + (serverNote ? " (" + esc(serverNote) + ")" : "") + ". Bấm Gửi đơn qua Zalo bên dưới để shop xử lý ngay."
          : "Chưa gọi được server" + (serverNote ? " (" + esc(serverNote) + ")" : "") + ", đơn chỉ lưu trên máy này. Bấm Gửi đơn qua Zalo để shop nhận đơn.";

      saveCart([]);
      document.querySelector("[data-checkout-body]").innerHTML =
        '<div class="success-card">' +
          '<div class="success-icon"><svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg></div>' +
          "<h2 style=\"letter-spacing:-.8px;margin-bottom:8px\">Đơn hàng đã được tạo</h2>" +
          '<p class="muted">Cảm ơn ' + esc(name) + "! " + statusNote + "</p>" +
          '<div class="order-code">' + esc(order.code) + "</div>" +
          '<div style="text-align:left;border:1px solid rgba(255,255,255,.1);border-radius:12px;padding:14px 16px;margin-bottom:18px">' + rows + "</div>" +
          '<div class="order-meta" style="text-align:left"><div><span>Link nhận dịch vụ</span><span style="max-width:60%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(link) + "</span></div>" +
          "<div><span>Tổng thanh toán</span><span><b>" + fmt(total) + "</b></span></div>" +
          "<div><span>Zalo xác nhận</span><span>" + esc(cfg("hotlineDisplay", cfg("hotline", ""))) + "</span></div>" +
          "<div><span>Trạng thái</span><span>" + statusHtml + "</span></div></div>" +
          qrBlock +
          '<a class="btn btn-primary btn-full mt-24" href="' + esc(zaloLink()) + '" target="_blank" rel="noopener">' +
            '<svg viewBox="0 0 24 24"><path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9.4 9.4 0 0 1-2.8-.4L4 21l1.6-4.2A8.4 8.4 0 1 1 21 11.5z"/></svg>' +
            "Gửi đơn qua Zalo</a>" +
          '<button class="btn btn-ghost btn-full" type="button" data-copy-order style="margin-top:10px">Copy nội dung đơn</button>' +
          '<p class="muted" style="font-size:.78rem;margin-top:12px">Zalo không cho phép điền sẵn nội dung từ website. Nếu cửa sổ chat trống, bấm <b>Copy nội dung đơn</b> rồi dán vào cuộc trò chuyện.</p>' +
          '<a class="btn btn-ghost btn-full btn-sm" href="index.html" style="margin-top:14px">Về trang chủ</a>' +
        "</div>";

      var copyBtn = document.querySelector("[data-copy-order]");
      if (copyBtn) {
        copyBtn.addEventListener("click", function () {
          copyText(message).then(function () {
            toast("Đã copy nội dung đơn — dán vào Zalo để gửi");
          });
        });
      }

      var payosBtn = document.querySelector("[data-payos]");
      if (payosBtn) {
        payosBtn.addEventListener("click", async function () {
          payosBtn.disabled = true;
          payosBtn.textContent = "Đang mở cổng thanh toán...";
          try {
            var r = await fetch("/api/orders/" + encodeURIComponent(order.code) + "/payos", {
              method: "POST",
              credentials: "same-origin"
            });
            var out2 = await r.json();
            if (!r.ok || !out2.ok) throw new Error(out2.error || "Không tạo được link thanh toán");
            location.href = out2.checkoutUrl;
          } catch (err) {
            payosBtn.disabled = false;
            payosBtn.textContent = "Thanh toán online (PayOS)";
            toast(err.message);
          }
        });
      }

      var copyStk = document.querySelector("[data-copy-stk]");
      if (copyStk) {
        copyStk.addEventListener("click", function () {
          copyText(String(bank.accountNumber)).then(function () { toast("Đã copy số tài khoản"); });
        });
      }
      var copyInfo = document.querySelector("[data-copy-info]");
      if (copyInfo) {
        copyInfo.addEventListener("click", function () {
          copyText(order.code).then(function () { toast("Đã copy nội dung chuyển khoản"); });
        });
      }
      var paidBtn = document.querySelector("[data-paid-intent]");
      if (paidBtn) {
        paidBtn.addEventListener("click", async function () {
          paidBtn.disabled = true;
          paidBtn.textContent = "Đang báo shop...";
          try {
            await fetch("/api/orders/" + encodeURIComponent(order.code) + "/pay-intent", { method: "POST" });
            paidBtn.textContent = "Đã báo shop — chờ xác nhận";
          } catch (e) {
            paidBtn.disabled = false;
            paidBtn.textContent = "Tôi đã chuyển khoản";
            toast("Chưa gửi được, vui lòng nhắn Zalo cho shop");
          }
        });
      }

      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  /* ---------------- Đơn hàng → Zalo ---------------- */
  var PAY_LABEL = {
    bank: "Chuyển khoản ngân hàng",
    momo: "Ví MoMo",
    zalopay: "ZaloPay"
  };

  function orderMessage(order) {
    var lines = [];
    lines.push("ĐƠN HÀNG " + cfg("brand", "TINSCAN") + " #" + order.code);
    lines.push("Khách hàng: " + order.name);
    lines.push("SĐT/Zalo: " + order.phone);
    if (order.email) lines.push("Email: " + order.email);
    lines.push("Link cần tăng: " + order.link);
    lines.push("Dịch vụ:");
    order.items.forEach(function (it) {
      var svc = byId(it.id);
      if (!svc) return;
      lines.push("• " + svc.name + " — " + fmtNum(it.qty) + " lượt — " + fmt((svc.pricePer1000 / 1000) * it.qty));
    });
    lines.push("Tổng cộng: " + fmt(order.total));
    lines.push("Thanh toán: " + (PAY_LABEL[order.payment] || order.payment));
    if (order.note) lines.push("Ghi chú: " + order.note);
    lines.push("Thời gian: " + new Date(order.createdAt).toLocaleString("vi-VN"));
    return lines.join("\n");
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(function () { return fallbackCopy(text); });
    }
    return Promise.resolve(fallbackCopy(text));
  }

  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (e) { /* bỏ qua */ }
    ta.remove();
  }

  /* Gửi đơn sang webhook trung gian (nếu đã cấu hình trong config.js).
     Webhook này sẽ gọi API Zalo OA / nhóm Zalo để bắn tin cho shop. */
  function sendToWebhook(order, message) {
    var url = cfg("webhookUrl", "");
    var statusEl = document.querySelector("[data-webhook-status]");
    if (!url) {
      if (statusEl) statusEl.innerHTML = "Đơn đã lưu trên trình duyệt này. Chưa cấu hình webhook tự động — hãy gửi qua Zalo ở trên.";
      return;
    }
    if (statusEl) statusEl.textContent = "Đang gửi đơn về Zalo...";
    var payload = {
      brand: cfg("brand", "TINSCAN"),
      code: order.code,
      name: order.name,
      phone: order.phone,
      email: order.email,
      link: order.link,
      note: order.note,
      payment: order.payment,
      total: order.total,
      items: order.items.map(function (it) {
        var svc = byId(it.id);
        return { id: it.id, name: svc ? svc.name : it.id, qty: it.qty };
      }),
      message: message,
      createdAt: order.createdAt
    };
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    })
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        if (statusEl) statusEl.innerHTML = '<span style="color:#6ee7b7">Đã gửi đơn về Zalo tự động.</span>';
      })
      .catch(function () {
        if (statusEl) statusEl.innerHTML = '<span style="color:#fbbf24">Chưa gửi tự động được — vui lòng bấm “Gửi đơn qua Zalo”.</span>';
      });
  }

  /* ---------------- Đồng bộ hotline / email / Zalo từ config ---------------- */
  function hydrateContacts() {
    var phone = cfg("hotline", "");
    var display = cfg("hotlineDisplay", phone);
    document.querySelectorAll('a[href^="tel:"]').forEach(function (a) {
      a.href = "tel:" + phone;
      if (/^[\d\s.+()-]+(\s*\(Zalo\))?$/.test(a.textContent.trim())) a.textContent = display + " (Zalo)";
    });
    document.querySelectorAll('a[href^="mailto:"]').forEach(function (a) {
      a.href = "mailto:" + cfg("email", "");
      a.textContent = cfg("email", "");
    });
    document.querySelectorAll("[data-zalo-phone]").forEach(function (el) {
      el.textContent = cfg("hotlineDisplay", phone);
    });
  }

  /* Nút chat Zalo nổi ở góc trái */
  function initZaloFab() {
    if (document.querySelector(".zalo-fab")) return;
    var a = document.createElement("a");
    a.className = "zalo-fab";
    a.href = zaloLink();
    a.target = "_blank";
    a.rel = "noopener";
    a.setAttribute("aria-label", "Chat Zalo với " + cfg("brand", "TINSCAN"));
    a.innerHTML =
      '<svg viewBox="0 0 24 24"><path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9.4 9.4 0 0 1-2.8-.4L4 21l1.6-4.2A8.4 8.4 0 1 1 21 11.5z"/></svg>' +
      "<span>Chat Zalo</span>";
    document.body.appendChild(a);
  }

  /* ---------------- Header / nav ---------------- */
  function initShell() {
    renderBadge();
    hydrateContacts();
    initZaloFab();
    var toggle = document.querySelector(".nav-toggle");
    var nav = document.querySelector(".main-nav");
    if (toggle && nav) {
      toggle.addEventListener("click", function () { nav.classList.toggle("open"); });
    }
    var path = location.pathname.split("/").pop() || "index.html";
    document.querySelectorAll(".main-nav a").forEach(function (a) {
      var href = a.getAttribute("href");
      if (href === path) a.classList.add("active");
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    initShell();
    initHome();
    initServices();
    renderPriceTable();
    initDetail();
    initCart();
    initCheckout();
  });

  // Cho phép trang khác gọi nhanh
  window.Tinscan = { addToCart: addToCart, fmt: fmt, toast: toast };
})();
