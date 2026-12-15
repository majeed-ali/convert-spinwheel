(function () {
  "use strict";

  // Set by the campaign editor to render the same popup without any network calls.
  const preview = window.__CS_PREVIEW__;
  const API = `${window.location.origin}/apps/convert-spin`;

  let root = null;
  let cData = null;
  let hasSpun = false;
  let userClosed = false;
  let impLogged = false;
  let lastFocus = null;

  function storage(method, ...args) {
    try {
      return localStorage[method](...args);
    } catch (e) {
      return null;
    }
  }

  function getSessionHash() {
    try {
      let s = sessionStorage.getItem("cs_session_hash");
      if (!s) {
        s = "cs_" + Math.random().toString(36).substring(2, 11) + Date.now().toString(36);
        sessionStorage.setItem("cs_session_hash", s);
      }
      return s;
    } catch (e) {
      return "cs_h";
    }
  }

  const shopDomain = () => (cData && cData.shopDomain) || root.getAttribute("data-shop") || window.location.hostname;
  const isInline = () => cData.type === "EMBED" || root.getAttribute("data-mode") === "inline";

  function init() {
    root = document.getElementById("convert-spin-root");
    if (!root) {
      root = document.createElement("div");
      root.id = "convert-spin-root";
      document.body.appendChild(root);
    }

    if (preview) {
      const show = (campaign) => {
        cData = campaign;
        renderDom();
        if (!isInline()) document.getElementById("cs-overlay").classList.add("cs-active");
      };
      window.addEventListener("message", (e) => {
        if (e.source === window.parent && e.data && e.data.csCampaign) show(e.data.csCampaign);
      });
      show(preview);
      return;
    }

    fetch(`${API}/campaign?shop=${encodeURIComponent(root.getAttribute("data-shop") || window.location.hostname)}`)
      .then((res) => res.json())
      .then((data) => {
        if (!data || !data.campaign) return;
        cData = data.campaign;
        if (data.shopDomain) cData.shopDomain = data.shopDomain;
        start();
      })
      .catch((err) => console.error("[CS] Init error:", err));
  }

  function start() {
    const trg = cData.triggers || {};
    const lockKey = `cs_claimed_time_${cData.id}`;
    const lockedUntil = parseInt(storage("getItem", lockKey), 10);
    if (Date.now() < lockedUntil) hasSpun = true;
    else storage("removeItem", lockKey);

    const cartTotal = parseFloat(root.getAttribute("data-cart-total") || "0");
    if (trg.cartValueMin && cartTotal < trg.cartValueMin) return;

    renderDom();
    if (isInline() || hasSpun) return;

    const autoShow = () => {
      if (!userClosed) showPopup();
    };

    const delay = typeof trg.timeDelay === "number" ? Math.max(5, trg.timeDelay) : 5;
    setTimeout(autoShow, delay * 1000);

    if (trg.exitIntent) {
      document.addEventListener("mouseleave", (e) => {
        if (e.clientY <= 10) autoShow();
      });
    }

    if (trg.scrollDepth > 0) {
      window.addEventListener(
        "scroll",
        () => {
          const doc = document.documentElement;
          const distance = doc.scrollHeight - doc.clientHeight;
          if (distance > 0 && (window.scrollY / distance) * 100 >= trg.scrollDepth) autoShow();
        },
        { passive: true },
      );
    }
  }

  function showPopup() {
    const o = document.getElementById("cs-overlay");
    if (!o || hasSpun || o.classList.contains("cs-active")) return;
    lastFocus = document.activeElement;
    o.classList.add("cs-active");
    o.querySelector(".cs-card").focus({ preventScroll: true });

    if (!impLogged && !preview) {
      impLogged = true;
      const body = JSON.stringify({ shopDomain: shopDomain(), campaignId: cData.id, sessionHash: getSessionHash() });
      if (navigator.sendBeacon) {
        navigator.sendBeacon(`${API}/impression`, body);
      } else {
        fetch(`${API}/impression`, { method: "POST", headers: { "Content-Type": "application/json" }, body }).catch(() => {});
      }
    }
  }

  function hidePopup() {
    const o = document.getElementById("cs-overlay");
    if (!o || !o.classList.contains("cs-active")) return;
    o.classList.remove("cs-active");
    userClosed = true;
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }

  /* ---------- Colors ---------- */

  const ctx = document.createElement("canvas").getContext("2d");

  // Any CSS color to [r, g, b]; null when it is invalid or see-through.
  function rgb(color) {
    if (!color || !ctx) return null;
    ctx.fillStyle = "#010203";
    ctx.fillStyle = color;
    const v = ctx.fillStyle;
    if (v === "#010203") return null;
    if (v[0] === "#") return [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16));
    const m = v.match(/^rgba?\(([^)]+)\)/);
    const parts = m ? m[1].split(",").map(parseFloat) : [];
    return parts.length === 4 && parts[3] > 0.5 ? parts.slice(0, 3) : null;
  }

  const css = (c) => `rgb(${c.map(Math.round).join(",")})`;
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

  function luminance(c) {
    const [r, g, b] = c.map((v) => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function contrast(a, b) {
    const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  }

  const BLACK = [17, 17, 17];
  const WHITE = [255, 255, 255];
  const readable = (bg) => (contrast(bg, WHITE) >= contrast(bg, BLACK) ? WHITE : BLACK);

  // Theme variables hold either a full color or bare numbers such as "18, 18, 18".
  function themeVariable(name) {
    const v = getComputedStyle(document.body).getPropertyValue(name).trim();
    return rgb(/^[\d.]+[\s,]+[\d.]+[\s,]+[\d.]+$/.test(v) ? `rgb(${v.split(/[\s,]+/).join(",")})` : v);
  }

  // Reads the look of the store's own theme.
  function storeColors() {
    const body = getComputedStyle(document.body);
    const bg = rgb(body.backgroundColor) || rgb(getComputedStyle(document.documentElement).backgroundColor) || WHITE;
    let text = rgb(body.color);
    if (!text || contrast(bg, text) < 4.5) text = readable(bg);

    const stands = (c) => c && contrast(c, bg) >= 1.6;
    let btn = null;
    const buttons = document.querySelectorAll(
      '[name="add"], .product-form__submit, .button--primary, .btn--primary, .button:not(.button--secondary):not(.button--tertiary), .btn:not(.btn--secondary)',
    );
    for (let i = 0; i < buttons.length && i < 20 && !btn; i++) {
      const c = rgb(getComputedStyle(buttons[i]).backgroundColor);
      if (stands(c)) btn = c;
    }
    if (!btn) {
      btn = ["--color-button", "--color-primary-button-background", "--color-button-background", "--color-primary"].map(themeVariable).find(stands) || text;
    }

    return { bg, text, btn, rim: btn, slices: [btn, mix(bg, text, 0.1), mix(btn, bg, 0.35)] };
  }

  function applyLook(thm, seg) {
    let look;
    if (thm.design === "store") {
      look = storeColors();
      const n = seg.length;
      // Two tones alternate; an odd last slice takes the third so neighbours never match.
      look.slices = seg.map((_, i) => look.slices[n % 2 && i === n - 1 ? 2 : i % 2]);
    } else {
      const bg = rgb(thm.backgroundColor) || WHITE;
      const text = rgb(thm.textColor) || readable(bg);
      const btn = rgb(thm.primaryColor) || text;
      look = { bg, text, btn, rim: rgb(thm.rimColor) || bg, slices: seg.map((g) => rgb(g.hexColor) || btn) };
    }

    const number = (v, fallback) => (v === undefined || v === "" || isNaN(v) ? fallback : Number(v));
    const heading = document.querySelector("main h1, main h2, h1, h2");
    const fonts = {
      sans: '"Helvetica Neue", Helvetica, Arial, sans-serif',
      serif: 'Georgia, "Times New Roman", serif',
    };
    const font = fonts[thm.font];

    const vars = {
      "--cs-bg": css(look.bg),
      "--cs-text": css(look.text),
      "--cs-muted": css(mix(look.bg, look.text, 0.75)),
      "--cs-line": css(mix(look.bg, look.text, 0.4)),
      "--cs-btn": css(look.btn),
      "--cs-btn-text": css(readable(look.btn)),
      "--cs-error": luminance(look.bg) < 0.2 ? "#ff8a80" : "#b3140c",
      "--cs-radius": `${number(thm.cornerRadius, 0)}px`,
      "--cs-overlay": number(thm.overlayOpacity, 70) / 100,
      "--cs-heading-font": font || (heading && !root.contains(heading) ? getComputedStyle(heading).fontFamily : "inherit"),
    };
    Object.keys(vars).forEach((k) => root.style.setProperty(k, vars[k]));
    root.style.fontFamily = font || "";
    return look;
  }

  /* ---------- Markup ---------- */

  // Inline and important, because many themes recolor every svg on the page.
  const paint = (fill, stroke) =>
    `style="fill:${fill ? css(fill) : "none"}!important;stroke:${stroke ? css(stroke) : "none"}!important"`;

  function buildSvg(seg, look) {
    const n = seg.length;
    if (!n) return "";
    const c = 150;
    const r = 140;
    const step = 360 / n;
    const at = (deg, radius) => {
      const a = ((deg - 90) * Math.PI) / 180;
      return `${(c + radius * Math.cos(a)).toFixed(2)} ${(c + radius * Math.sin(a)).toFixed(2)}`;
    };

    const slices = seg
      .map((g, i) => {
        const fill = look.slices[i];
        const label = String(g.label || "");
        const size = Math.min(15, (4 * r) / n, 88 / (Math.max(label.length, 1) * 0.64));
        const [x, y] = at((i + 0.5) * step, r - 22).split(" ");
        return `<path d="M${c} ${c}L${at(i * step, r)}A${r} ${r} 0 0 1 ${at((i + 1) * step, r)}Z" ${paint(fill, look.bg)} stroke-width="2.5" stroke-linejoin="round"/>
          <text x="${x}" y="${y}" ${paint(readable(fill))} font-size="${size.toFixed(1)}" text-anchor="end" dy=".35em" transform="rotate(${(i + 0.5) * step - 90} ${x} ${y})">${esc(label)}</text>`;
      })
      .join("");

    return `<svg viewBox="0 0 300 300" aria-hidden="true">
        <g class="cs-spinner" id="cs-spinner">${slices}
          <circle cx="${c}" cy="${c}" r="${r + 0.5}" ${paint(null, look.rim)} stroke-width="5"/>
          <circle cx="${c}" cy="${c}" r="16" ${paint(look.bg, look.rim)} stroke-width="4"/>
        </g>
        <path d="M274 150L304 137V163Z" ${paint(look.btn, look.bg)} stroke-width="3"/>
      </svg>`;
  }

  function renderDom() {
    const thm = cData.themeSettings || {};
    const seg = cData.segments || [];
    const look = applyLook(thm, seg);
    const inline = isInline();

    const card = `
      <div class="cs-card${inline ? " cs-inline" : ""}" ${inline ? "" : 'role="dialog" aria-modal="true" aria-labelledby="cs-title" tabindex="-1"'}>
        ${inline ? "" : '<button id="cs-close" type="button" class="cs-close" aria-label="Close"><svg viewBox="0 0 18 18" aria-hidden="true"><path d="M2 2l14 14M16 2L2 16" style="stroke:currentColor!important" stroke-width="2"/></svg></button>'}
        <div class="cs-wheel">${buildSvg(seg, look)}</div>
        <div class="cs-content" id="cs-content" aria-live="polite">
          <h2 class="cs-title" id="cs-title" role="heading" aria-level="2">${esc(thm.title || "Spin to win")}</h2>
          <p class="cs-subtitle">${esc(thm.subtitle || "Enter your email for a chance to win.")}</p>
          <div class="cs-error" id="cs-error" role="alert" hidden></div>
          <form id="cs-form" class="cs-form">
            <input type="email" id="cs-email" class="cs-input" placeholder="Email address" aria-label="Email address" autocomplete="email" required>
            ${thm.requirePhone ? '<input type="tel" id="cs-phone" class="cs-input" placeholder="Phone number" aria-label="Phone number" autocomplete="tel" required>' : ""}
            <label class="cs-consent">
              <input type="checkbox" required checked>
              <span>${esc(thm.gdprNotice || "I agree to receive marketing updates.")}</span>
            </label>
            <button type="submit" id="cs-submit" class="cs-btn">${esc(thm.buttonText || "Spin the wheel")}</button>
          </form>
        </div>
      </div>`;

    if (inline) {
      root.innerHTML = card;
    } else {
      const mode = /^SLIDE_?IN$/.test(cData.type) ? "cs-slidein" : "cs-popup";
      const icon = thm.launcherSvg ? `<span>${thm.launcherSvg}</span>` : "";
      root.innerHTML = `
        <div id="cs-overlay" class="cs-overlay ${mode}">${card}</div>
        <button id="cs-launcher" type="button" class="cs-launcher${thm.launcherPosition === "right" ? " cs-right" : ""}" ${hasSpun ? "hidden" : ""}>${icon}${esc(thm.floatingLauncherText || "Spin to win")}</button>`;

      const overlay = document.getElementById("cs-overlay");
      document.getElementById("cs-close").addEventListener("click", hidePopup);
      overlay.addEventListener("click", (e) => {
        if (e.target === overlay) hidePopup();
      });
      overlay.addEventListener("keydown", (e) => {
        if (e.key === "Escape") hidePopup();
      });
      document.getElementById("cs-launcher").addEventListener("click", showPopup);
    }

    document.getElementById("cs-form").addEventListener("submit", onSpin);
  }

  /* ---------- Spin ---------- */

  function onSpin(e) {
    e.preventDefault();
    if (hasSpun) return;

    const btn = document.getElementById("cs-submit");
    const errBox = document.getElementById("cs-error");
    const btnText = btn.textContent;
    const phone = document.getElementById("cs-phone");
    const fail = (message) => {
      errBox.textContent = message;
      errBox.hidden = false;
      btn.disabled = false;
      btn.textContent = btnText;
    };

    errBox.hidden = true;
    btn.disabled = true;
    btn.textContent = "Spinning…";

    if (preview) {
      spinTo({ winningIndex: 0, segmentLabel: cData.segments[0].label, discountCode: "PREVIEW" });
      return;
    }

    fetch(`${API}/spin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        shopDomain: shopDomain(),
        campaignId: cData.id,
        email: document.getElementById("cs-email").value,
        phone: phone ? phone.value : "",
        sessionHash: getSessionHash(),
        deviceType: window.innerWidth < 768 ? "mobile" : "desktop",
      }),
    })
      .then((r) => r.json())
      .then((res) => {
        if (!res || !res.success) {
          fail((res && res.error) || "Unable to spin right now. Please try again.");
          return;
        }
        hasSpun = true;
        const launcher = document.getElementById("cs-launcher");
        if (launcher) launcher.hidden = true;

        const trg = cData.triggers || {};
        const mins = typeof trg.recurrenceInterval === "number" ? trg.recurrenceInterval : 15;
        storage("setItem", `cs_claimed_time_${cData.id}`, String(Date.now() + mins * 6e4));
        spinTo(res);
      })
      .catch((err) => {
        console.error("[CS] Spin error", err);
        fail("Network error. Please try again.");
      });
  }

  function spinTo(res) {
    const step = 360 / cData.segments.length;
    // The pointer sits on the right, a quarter turn from the top.
    const turn = 1800 + 90 - (res.winningIndex + 0.5) * step;
    document.getElementById("cs-spinner").style.transform = `rotate(${turn}deg)`;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setTimeout(() => renderWin(res), still ? 400 : 4700);
  }

  function renderWin(res) {
    const col = document.getElementById("cs-content");
    if (!col) return;

    if (res.discountType === "TRY_AGAIN" || !res.discountCode) {
      col.innerHTML = `<h2 class="cs-title" id="cs-title">No win this time</h2><p class="cs-subtitle">Thank you for playing.</p>`;
      return;
    }

    col.innerHTML = `
      <h2 class="cs-title" id="cs-title">You won ${esc(res.segmentLabel)}</h2>
      <p class="cs-subtitle">Use this code at checkout.</p>
      <div class="cs-code">${esc(res.discountCode)}</div>
      <button type="button" class="cs-btn" id="cs-copy">Copy and apply discount</button>`;

    document.getElementById("cs-copy").addEventListener("click", (e) => {
      if (preview) return;
      try {
        navigator.clipboard.writeText(res.discountCode);
      } catch (err) {}
      e.target.textContent = "Copied";
      window.location.href = `/discount/${encodeURIComponent(res.discountCode)}`;
    });
  }

  function esc(s) {
    return String(s === undefined || s === null ? "" : s).replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
