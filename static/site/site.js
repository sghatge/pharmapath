var ppT = window.ppT || function (k) { return k; };
/* Pharmapath site behaviour: test list, WhatsApp message, filters, open status, 3D and motion. */
(function () {
  "use strict";
  var doc = document.documentElement;
  doc.classList.add("js");
  var PP = window.PP || {};
  var PHONE = PP.phone || "919172899472";
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  var KEY = "pp-test-list";

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function rupees(n) { return "₹" + Math.round(n).toLocaleString("en-IN"); }

  /* ---------- selected tests (kept in this browser so the list follows you across pages) ---------- */
  var sel = {};
  try { sel = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { sel = {}; }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(sel)); } catch (e) {} }

  function message() {
    var ids = Object.keys(sel), lines = [ppT("hello")], total = 0;
    ids.forEach(function (id) { lines.push("- " + sel[id].name + " (" + rupees(sel[id].price) + ")"); total += sel[id].price; });
    if (!ids.length) lines = [ppT("helloEmpty")];
    else lines.push(ppT("total") + rupees(total));
    if (window.PP_LANG === "mr") lines.push(ppT("lang"));
    $$("[data-field]").forEach(function (f) { if (f.value.trim()) lines.push(ppT(f.dataset.field) + ": " + f.value.trim()); });
    return "https://wa.me/" + PHONE + "?text=" + encodeURIComponent(lines.join("\n"));
  }

  var shownTotal = 0;
  function tweenTotal(to) {
    var els = $$("[data-total]");
    if (reduce) { els.forEach(function (e) { e.textContent = rupees(to); }); shownTotal = to; return; }
    var from = shownTotal, start = null;
    function step(t) {
      if (!start) start = t;
      var k = Math.min(1, (t - start) / 450), v = from + (to - from) * (1 - Math.pow(1 - k, 3));
      els.forEach(function (e) { e.textContent = rupees(v); });
      if (k < 1) requestAnimationFrame(step); else shownTotal = to;
    }
    requestAnimationFrame(step);
  }

  function render() {
    var ids = Object.keys(sel), total = 0;
    ids.forEach(function (id) { total += sel[id].price; });
    $$("[data-count]").forEach(function (e) { e.textContent = ids.length + (ids.length === 1 ? ppT("test") : ppT("tests")); });
    tweenTotal(total);
    $$("[data-book]").forEach(function (a) { a.href = message(); });
    var bar = $("[data-bookbar]");
    if (bar) { if (ids.length) bar.removeAttribute("data-empty"); else bar.setAttribute("data-empty", ""); }
  }

  $$("input[data-test]").forEach(function (box) {
    box.checked = !!sel[box.dataset.test];
    box.addEventListener("change", function () {
      if (box.checked) sel[box.dataset.test] = { name: box.dataset.name, price: Number(box.dataset.price) };
      else delete sel[box.dataset.test];
      $$('input[data-test="' + box.dataset.test + '"]').forEach(function (o) { o.checked = box.checked; });
      save(); render();
    });
  });
  $$("[data-field]").forEach(function (f) { f.addEventListener("input", function () { $$("[data-book]").forEach(function (a) { a.href = message(); }); }); });
  var slip = $("[data-slip]");
  if (slip) slip.addEventListener("submit", function (e) { e.preventDefault(); });
  var clear = $("[data-clear]");
  if (clear) clear.addEventListener("click", function () {
    sel = {}; save(); $$("input[data-test]").forEach(function (b) { b.checked = false; }); render();
  });
  render();

  /* ---------- integration: live prices from a published Google Sheet (CSV) ----------
     Columns: id,name,category,price,tube,fasting. The page keeps its built-in prices if the sheet can't be read. */
  function parseCsv(text) {
    var rows = [], row = [], cell = "", q = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
      else if (c === '"') q = true;
      else if (c === ",") { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
      else cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }
  if (PP.pricesCsv && window.fetch) {
    fetch(PP.pricesCsv, { cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); }).then(function (text) {
      var rows = parseCsv(text), head = rows.shift().map(function (h) { return h.trim().toLowerCase(); });
      var iId = head.indexOf("id"), iName = head.indexOf("name"), iPrice = head.indexOf("price");
      if (iId < 0 || iPrice < 0) return;
      rows.forEach(function (r) {
        var id = (r[iId] || "").trim(), price = Number(String(r[iPrice] || "").replace(/[^0-9.]/g, ""));
        if (!id || !price) return;
        $$('input[data-test="' + id + '"]').forEach(function (box) {
          box.dataset.price = String(price);
          if (iName > -1 && r[iName]) box.dataset.name = r[iName].trim();
          var row = box.closest(".test"); if (row) { var p = $(".t-price", row); if (p) p.textContent = rupees(price); }
          var card = box.closest(".pkg"); if (card) { var s = $(".pkg-price strong", card); if (s) s.textContent = rupees(price); }
        });
        if (sel[id]) sel[id].price = price;
      });
      save(); render();
    }).catch(function () {});
  }

  /* ---------- integration: booking register (Google Apps Script) + analytics event ---------- */
  $$("[data-book]").forEach(function (a) {
    a.addEventListener("click", function () {
      var ids = Object.keys(sel), total = 0, payload = { page: location.pathname.split("/").pop() || "index.html", tests: [], total: 0 };
      ids.forEach(function (id) { payload.tests.push(sel[id].name); total += sel[id].price; });
      payload.total = total;
      $$("[data-field]").forEach(function (f) { payload[f.dataset.field.toLowerCase()] = f.value.trim(); });
      if (PP.webhook && navigator.sendBeacon) {
        try { navigator.sendBeacon(PP.webhook, new Blob([JSON.stringify(payload)], { type: "text/plain" })); } catch (e) {}
      }
      if (typeof window.gtag === "function") window.gtag("event", "book_whatsapp", { value: total, currency: "INR", items: ids.length });
    });
  });

  /* ---------- search and category filter ---------- */
  var q = $("[data-search-input]"), cat = "";
  function filter() {
    var term = q ? q.value.trim().toLowerCase() : "", shown = 0;
    $$(".tests-list .test").forEach(function (row) {
      var ok = (!term || row.dataset.search.indexOf(term) > -1) && (!cat || row.dataset.cat === cat);
      row.hidden = !ok; if (ok) shown++;
    });
    var em = $("[data-empty-msg]"); if (em) em.hidden = shown > 0;
  }
  if (q) q.addEventListener("input", filter);
  /* arrive from the home page search or a health-concern tile */
  try {
    var params = new URLSearchParams(location.search);
    if (q && params.get("q")) { q.value = params.get("q"); }
    var pc = params.get("cat");
    if (pc) $$("[data-cat-filter]").forEach(function (c) { if (c.dataset.catFilter === pc) { cat = pc; c.setAttribute("aria-pressed", "true"); } else c.setAttribute("aria-pressed", "false"); });
    if (params.get("q") || pc) filter();
  } catch (e) {}
  $$("[data-cat-filter]").forEach(function (chip) {
    chip.addEventListener("click", function () {
      cat = chip.dataset.catFilter;
      $$("[data-cat-filter]").forEach(function (c) { c.setAttribute("aria-pressed", c === chip ? "true" : "false"); });
      filter();
    });
  });

  /* ---------- open now (India time) ---------- */
  var st = $("[data-open-status]");
  if (st) {
    try {
      var parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", weekday: "short", hour: "numeric", minute: "numeric", hour12: false }).formatToParts(new Date());
      var get = function (t) { return (parts.filter(function (p) { return p.type === t; })[0] || {}).value; };
      var day = get("weekday"), mins = Number(get("hour")) * 60 + Number(get("minute"));
      var open = day === "Sun" ? mins >= 480 && mins < 780 : mins >= 420 && mins < 1200;
      var closes = day === "Sun" ? ppT("h13") : ppT("h20");
      var openAt = day === "Sun" ? 480 : 420, nextIsSun = day === "Sat";
      var text = open ? ppT("openUntil") + closes
        : mins < openAt ? ppT("closedToday") + (day === "Sun" ? ppT("h8") : ppT("h7"))
        : ppT("closedTomorrow") + (nextIsSun ? ppT("h8") : ppT("h7"));
      st.lastElementChild.textContent = text;
      if (open) st.classList.add("is-open");
    } catch (e) {}
  }

  /* ---------- hero headline: words reveal in sequence ---------- */
  var h1 = $(".hero h1");
  if (h1 && !reduce) {
    var words = h1.textContent.trim().split(/\s+/);
    h1.setAttribute("aria-label", h1.textContent.trim());
    h1.innerHTML = words.map(function (w, i) { return '<span class="w" aria-hidden="true" style="--d:' + i + '">' + w + "</span>"; }).join(" ");
  }

  /* ---------- the hero slip leans gently toward the pointer ---------- */
  function tilt(el, max) {
    if (!finePointer || reduce) return;
    el.addEventListener("pointermove", function (e) {
      if (e.target.closest("label, a, button, input, summary")) return; // hold still under the pointer so clicks land
      var r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      el.style.setProperty("--ry", ((x - .5) * max).toFixed(2) + "deg");
      el.style.setProperty("--rx", ((.5 - y) * max).toFixed(2) + "deg");
      el.style.setProperty("--mx", (x * 100).toFixed(1) + "%");
      el.style.setProperty("--my", (y * 100).toFixed(1) + "%");
    });
    el.addEventListener("pointerleave", function () { el.style.setProperty("--rx", "0deg"); el.style.setProperty("--ry", "0deg"); });
  }
  $$(".slip").forEach(function (el) { tilt(el, 4); });

  /* ---------- the sample tube fills as you read the steps ---------- */
  var tube = $(".fill-tube"), steps = $$(".steps li");
  if (tube && steps.length) {
    var onScroll = function () {
      var mid = window.innerHeight * .6, n = 0;
      steps.forEach(function (li) { var on = li.getBoundingClientRect().top < mid; li.classList.toggle("on", on); if (on) n++; });
      tube.style.setProperty("--p", String(Math.max(.12, n / steps.length)));
    };
    window.addEventListener("scroll", onScroll, { passive: true }); onScroll();
  }

  /* ---------- hero background: slow 3D drift of red blood cells ---------- */
  var cv = $(".cells");
  if (cv && cv.getContext) {
    var ctx = cv.getContext("2d"), W = 0, H = 0, dpr = Math.min(window.devicePixelRatio || 1, 2), cells = [], mx = 0, my = 0, running = true;
    var size = function () {
      var r = cv.getBoundingClientRect(); W = r.width; H = r.height;
      cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    var make = function (i) {
      var z = Math.random();
      return { x: Math.random() * W, y: Math.random() * H, z: z, r: 14 + z * 26, a: Math.random() * 6.28, spin: (Math.random() - .5) * .006,
        tilt: Math.random() * 6.28, tiltSpeed: .004 + Math.random() * .008, vx: (Math.random() - .5) * .18, vy: -.06 - Math.random() * .16, teal: i % 7 === 0 };
    };
    var drawCell = function (c) {
      var px = c.x + mx * (c.z * 18), py = c.y + my * (c.z * 12);
      var squash = .35 + .65 * Math.abs(Math.cos(c.tilt));  // turning disc reads as 3D
      ctx.save(); ctx.translate(px, py); ctx.rotate(c.a); ctx.scale(1, squash);
      ctx.globalAlpha = .1 + c.z * .2;
      var g = ctx.createRadialGradient(0, 0, c.r * .1, 0, 0, c.r);
      if (c.teal) { g.addColorStop(0, "rgba(11,110,107,.25)"); g.addColorStop(.55, "rgba(11,110,107,.55)"); g.addColorStop(1, "rgba(11,110,107,0)"); }
      else { g.addColorStop(0, "rgba(196,64,77,.35)"); g.addColorStop(.5, "rgba(163,32,46,.75)"); g.addColorStop(.85, "rgba(163,32,46,.55)"); g.addColorStop(1, "rgba(163,32,46,0)"); }
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, c.r, 0, 6.283); ctx.fill();
      ctx.restore();
    };
    var frame = function () {
      if (!running) return;
      ctx.clearRect(0, 0, W, H);
      cells.forEach(function (c) {
        c.x += c.vx; c.y += c.vy * (0.5 + c.z); c.a += c.spin; c.tilt += c.tiltSpeed;
        if (c.y < -50) { c.y = H + 50; c.x = Math.random() * W; }
        if (c.x < -50) c.x = W + 50; if (c.x > W + 50) c.x = -50;
        drawCell(c);
      });
      requestAnimationFrame(frame);
    };
    size();
    var count = Math.round(Math.min(34, Math.max(14, W / 40)));
    for (var i = 0; i < count; i++) cells.push(make(i));
    cells.sort(function (a, b) { return a.z - b.z; });
    window.addEventListener("resize", size);
    if (finePointer) window.addEventListener("pointermove", function (e) { mx = e.clientX / window.innerWidth - .5; my = e.clientY / window.innerHeight - .5; }, { passive: true });
    if (reduce) { cells.forEach(drawCell); }
    else {
      requestAnimationFrame(frame);
      if ("IntersectionObserver" in window) new IntersectionObserver(function (es) {
        var vis = es[0].isIntersecting; if (vis && !running) { running = true; requestAnimationFrame(frame); } else if (!vis) running = false;
      }).observe(cv);
    }
  }
})();
