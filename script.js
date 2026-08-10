document.addEventListener("DOMContentLoaded", () => {
  const hasGsap = typeof window.gsap !== "undefined";

  /* =========================================================
     1. LIVE CLOCK
  ========================================================= */
  const clockEl = document.getElementById("menubar-clock");
  function tickClock() {
    const now = new Date();
    const dateStr = now.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
    const timeStr = now.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    clockEl.textContent = `${dateStr}  ${timeStr}`;
  }
  tickClock();
  setInterval(tickClock, 1000 * 15);

  /* =========================================================
     2. CONTROL CENTER
  ========================================================= */
  const ccBtn = document.getElementById("control-center-btn");
  const ccPanel = document.getElementById("control-center");
  ccBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    ccPanel.hidden = !ccPanel.hidden;
  });
  document.addEventListener("click", () => { ccPanel.hidden = true; });
  ccPanel.addEventListener("click", (e) => e.stopPropagation());

  /* =========================================================
     3. SPOTLIGHT
  ========================================================= */
  const spotlight = document.getElementById("spotlight");
  const spotlightInput = document.getElementById("spotlight-input");
  const spotlightBtn = document.getElementById("spotlight-btn");

  function openSpotlight() {
    spotlight.hidden = false;
    ccPanel.hidden = true;
    setTimeout(() => spotlightInput.focus(), 10);
  }
  function closeSpotlight() {
    spotlight.hidden = true;
    spotlightInput.value = "";
  }
  spotlightBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    spotlight.hidden ? openSpotlight() : closeSpotlight();
  });
  spotlight.addEventListener("click", (e) => { if (e.target === spotlight) closeSpotlight(); });

  document.addEventListener("keydown", (e) => {
    const isSpotlightCombo = (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k";
    if (isSpotlightCombo) {
      e.preventDefault();
      spotlight.hidden ? openSpotlight() : closeSpotlight();
    } else if (e.key === "Escape") {
      closeSpotlight();
      closeContextMenu();
    }
  });

  /* =========================================================
     4. DOCK MAGNIFICATION (continuous, cursor-driven)
  ========================================================= */
  const dock = document.querySelector(".nav-bar");
  const items = Array.from(document.querySelectorAll(".nav-item"));
  const isCoarsePointer = window.matchMedia("(pointer: coarse)").matches;

  const BASE_SCALE = 1;
  const MAX_SCALE = 1.55;
  const SPREAD = 46; // px — influence radius, tuned to icon pitch (~64px)

  let rafId = null;
  let pointerX = null;
  let hovering = false;

  const gaussian = (distance, spread) => Math.exp(-(distance * distance) / (2 * spread * spread));

  function applyScales() {
    rafId = null;
    if (!hovering || pointerX === null) return;
    items.forEach((item) => {
      const rect = item.getBoundingClientRect();
      const center = rect.left + rect.width / 2;
      const distance = Math.abs(pointerX - center);
      const influence = gaussian(distance, SPREAD);
      const scale = BASE_SCALE + (MAX_SCALE - BASE_SCALE) * influence;
      item.style.setProperty("--scale", scale.toFixed(3));
    });
  }

  function scheduleUpdate() {
    if (rafId === null) rafId = requestAnimationFrame(applyScales);
  }

  function resetScales() {
    items.forEach((item) => {
      if (hasGsap) {
        gsap.killTweensOf(item);
        gsap.to(item, { "--scale": 1, duration: 0.4, ease: "power3.out" });
      } else {
        item.style.setProperty("--scale", 1);
      }
    });
  }

  if (!isCoarsePointer) {
    dock.addEventListener("mouseenter", () => { hovering = true; });
    dock.addEventListener("mousemove", (e) => {
      pointerX = e.clientX;
      scheduleUpdate();
    });
    dock.addEventListener("mouseleave", () => {
      hovering = false;
      pointerX = null;
      resetScales();
    });
  }

  /* =========================================================
     5. TOOLTIPS
  ========================================================= */
  items.forEach((item) => {
    const link = item.querySelector(".nav-item__link");
    const show = () => item.classList.add("tooltip-visible");
    const hide = () => item.classList.remove("tooltip-visible");
    item.addEventListener("mouseenter", show);
    item.addEventListener("mouseleave", hide);
    link.addEventListener("touchstart", () => {
      show();
      clearTimeout(item._tt);
      item._tt = setTimeout(hide, 1200);
    }, { passive: true });
  });

  /* =========================================================
     6. WINDOW MANAGEMENT
  ========================================================= */
  const windowsLayer = document.getElementById("windows-layer");
  const activeAppNameEl = document.getElementById("active-app-name");
  const openWindows = new Map(); // appName -> { el, item }
  let zCounter = 10;
  let winOffset = 0;

  function windowContentFor(app, accent, tagline, iconSrc) {
    return `
      <div class="app-window__header">
        ${iconSrc ? `<img class="app-window__icon" src="${iconSrc}" alt="">` : `<div class="app-window__icon"></div>`}
        <div>
          <div class="app-window__name">${app}</div>
          <div class="app-window__tagline">${tagline}</div>
        </div>
      </div>
      <div class="skeleton-block" style="background:linear-gradient(135deg, ${accent}33, transparent)"></div>
      <div class="skeleton-line" style="width:80%"></div>
      <div class="skeleton-line" style="width:60%"></div>
      <div class="skeleton-line" style="width:70%"></div>
    `;
  }

  function focusWindow(win) {
    zCounter += 1;
    win.el.style.zIndex = zCounter;
    openWindows.forEach(({ el }) => el.classList.remove("is-focused"));
    win.el.classList.add("is-focused");
    activeAppNameEl.textContent = win.appName;
  }

  function openApp(item) {
    const appName = item.dataset.app;
    const accent = item.dataset.accent || "#0a84ff";
    const tagline = item.dataset.tagline || "";
    const img = item.querySelector("img.image");
    const iconSrc = img ? img.getAttribute("src") : null;

    // already open? just focus + bounce
    if (openWindows.has(appName)) {
      const win = openWindows.get(appName);
      focusWindow(win);
      bounceIcon(item);
      return;
    }

    bounceIcon(item);
    item.classList.add("is-running");

    const el = document.createElement("div");
    el.className = "app-window";
    winOffset = (winOffset + 28) % 180;
    const startRect = item.getBoundingClientRect();
    const layerRect = windowsLayer.getBoundingClientRect();
    const finalLeft = Math.max(20, layerRect.width / 2 - 230 + winOffset - 90);
    const finalTop = Math.max(20, layerRect.height / 2 - 170 + winOffset - 90);

    el.style.left = finalLeft + "px";
    el.style.top = finalTop + "px";
    el.innerHTML = `
      <div class="app-window__titlebar">
        <div class="traffic-lights">
          <button class="traffic-light traffic-light--close" aria-label="Close"><span>&times;</span></button>
          <button class="traffic-light traffic-light--min" aria-label="Minimize"><span>&minus;</span></button>
          <button class="traffic-light traffic-light--max" aria-label="Maximize"><span>&#43;</span></button>
        </div>
        <div class="app-window__title">${appName}</div>
      </div>
      <div class="app-window__body">${windowContentFor(appName, accent, tagline, iconSrc)}</div>
    `;
    windowsLayer.appendChild(el);

    const win = { el, item, appName };
    openWindows.set(appName, win);
    focusWindow(win);

    // genie-style open, originating from the dock icon
    const originX = startRect.left + startRect.width / 2 - (finalLeft + 230);
    const originY = startRect.top - finalTop;

    if (hasGsap) {
      gsap.fromTo(
        el,
        { opacity: 0, scale: 0.3, x: originX, y: originY, transformOrigin: "50% 100%" },
        { opacity: 1, scale: 1, x: 0, y: 0, duration: 0.42, ease: "back.out(1.5)" }
      );
    } else {
      el.style.opacity = "1";
    }

    makeDraggable(el);
    el.addEventListener("mousedown", () => focusWindow(win));

    el.querySelector(".traffic-light--close").addEventListener("click", (e) => {
      e.stopPropagation();
      closeApp(win);
    });
    el.querySelector(".traffic-light--min").addEventListener("click", (e) => {
      e.stopPropagation();
      minimizeApp(win);
    });
    el.querySelector(".traffic-light--max").addEventListener("click", (e) => {
      e.stopPropagation();
      toggleMaximize(win);
    });
  }

  function closeApp(win) {
    openWindows.delete(win.appName);
    win.item.classList.remove("is-running");
    if (hasGsap) {
      gsap.to(win.el, {
        opacity: 0, scale: 0.85, duration: 0.18, ease: "power1.in",
        onComplete: () => win.el.remove(),
      });
    } else {
      win.el.remove();
    }
    updateMenubarAfterClose();
  }

  function minimizeApp(win) {
    const item = win.item;
    const dockRect = item.getBoundingClientRect();
    const winRect = win.el.getBoundingClientRect();
    const dx = dockRect.left + dockRect.width / 2 - (winRect.left + winRect.width / 2);
    const dy = dockRect.top - (winRect.top + winRect.height / 2);

    if (hasGsap) {
      gsap.to(win.el, {
        x: `+=${dx}`, y: `+=${dy}`, scale: 0.08, opacity: 0,
        duration: 0.45, ease: "power2.in",
        onComplete: () => { win.el.style.display = "none"; },
      });
    } else {
      win.el.style.display = "none";
    }
  }

  function toggleMaximize(win) {
    const el = win.el;
    if (el.dataset.maxed === "1") {
      el.style.width = el.dataset.prevW;
      el.style.left = el.dataset.prevL;
      el.style.top = el.dataset.prevT;
      el.style.height = el.dataset.prevH || "";
      el.dataset.maxed = "0";
    } else {
      el.dataset.prevW = el.style.width || "460px";
      el.dataset.prevL = el.style.left;
      el.dataset.prevT = el.style.top;
      el.dataset.prevH = el.style.height || "";
      const layerRect = windowsLayer.getBoundingClientRect();
      el.style.left = "24px";
      el.style.top = "24px";
      el.style.width = (layerRect.width - 48) + "px";
      el.style.height = (layerRect.height - 48) + "px";
      el.dataset.maxed = "1";
    }
  }

  function updateMenubarAfterClose() {
    if (openWindows.size === 0) {
      activeAppNameEl.textContent = "Finder";
      return;
    }
    const last = Array.from(openWindows.values()).sort(
      (a, b) => parseInt(b.el.style.zIndex) - parseInt(a.el.style.zIndex)
    )[0];
    activeAppNameEl.textContent = last.appName;
  }

  function bounceIcon(item) {
    if (!hasGsap) return;
    gsap.killTweensOf(item);
    gsap.timeline({ defaults: { ease: "power2.out" } })
      .to(item, { "--scale": 1.35, y: -20, duration: 0.15 })
      .to(item, { "--scale": 1, y: 0, duration: 0.5, ease: "bounce.out" });
  }

  function makeDraggable(el) {
    const handle = el.querySelector(".app-window__titlebar");
    let startX, startY, startLeft, startTop, dragging = false;

    handle.addEventListener("mousedown", (e) => {
      if (e.target.closest(".traffic-light")) return;
      dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      const rect = el.getBoundingClientRect();
      const layerRect = windowsLayer.getBoundingClientRect();
      startLeft = rect.left - layerRect.left;
      startTop = rect.top - layerRect.top;
      document.body.style.userSelect = "none";
    });

    document.addEventListener("mousemove", (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      el.style.left = startLeft + dx + "px";
      el.style.top = Math.max(0, startTop + dy) + "px";
    });

    document.addEventListener("mouseup", () => {
      dragging = false;
      document.body.style.userSelect = "";
    });
  }

  /* wire up dock clicks */
  items.forEach((item) => {
    const link = item.querySelector(".nav-item__link");
    link.addEventListener("click", () => openApp(item));
  });

  /* =========================================================
     7. RIGHT-CLICK CONTEXT MENU ON DOCK ICONS
  ========================================================= */
  const ctxMenu = document.getElementById("context-menu");

  function closeContextMenu() { ctxMenu.hidden = true; }

  items.forEach((item) => {
    item.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      const appName = item.dataset.app;
      const isOpen = openWindows.has(appName);
      ctxMenu.innerHTML = `
        <li data-action="open">Open</li>
        <li class="is-divider"></li>
        <li data-action="keep">Keep in Dock</li>
        ${isOpen ? '<li data-action="quit">Quit</li>' : ""}
      `;
      ctxMenu.style.left = e.clientX + "px";
      ctxMenu.style.top = e.clientY + "px";
      ctxMenu.hidden = false;

      ctxMenu.querySelectorAll("li[data-action]").forEach((li) => {
        li.addEventListener("click", () => {
          const action = li.dataset.action;
          if (action === "open") openApp(item);
          if (action === "quit" && openWindows.has(appName)) closeApp(openWindows.get(appName));
          closeContextMenu();
        });
      });
    });
  });

  document.addEventListener("click", closeContextMenu);
  document.addEventListener("scroll", closeContextMenu, true);
});
