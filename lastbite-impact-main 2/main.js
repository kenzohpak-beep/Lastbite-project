(() => {
  const qsa = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  // Mobile menu toggle (with basic accessibility)
  const menuBtn = document.getElementById("menuBtn");
  const menu = document.getElementById("menu");

  const isMenuOpen = () => !!(menu && menu.classList.contains("isOpen"));

  const setMenuState = (open) => {
    if (!menuBtn || !menu) return;

    menu.classList.toggle("isOpen", open);
    menuBtn.setAttribute("aria-expanded", String(open));

    const sr = menuBtn.querySelector(".sr");
    if (sr) sr.textContent = open ? "Close menu" : "Open menu";

    document.body.classList.toggle("noScroll", open);
  };

  if (menuBtn && menu) {
    menuBtn.addEventListener("click", () => {
      const open = !isMenuOpen();
      setMenuState(open);

      if (open) {
        const firstLink = menu.querySelector("a");
        if (firstLink) firstLink.focus({ preventScroll: true });
      } else {
        menuBtn.focus({ preventScroll: true });
      }
    });

    // Close on any menu link click
    qsa("a", menu).forEach((a) => a.addEventListener("click", () => setMenuState(false)));

    // Close when clicking outside the menu
    document.addEventListener("click", (e) => {
      if (!isMenuOpen()) return;
      const t = e.target;
      if (!(t instanceof Node)) return;
      if (menu.contains(t) || menuBtn.contains(t)) return;
      setMenuState(false);
    });

    // Close on Escape
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (!isMenuOpen()) return;
      e.preventDefault();
      setMenuState(false);
      menuBtn.focus({ preventScroll: true });
    });

    // Avoid a stuck overlay state if resizing from mobile → desktop
    window.addEventListener(
      "resize",
      () => {
        if (window.innerWidth > 760 && isMenuOpen()) setMenuState(false);
      },
      { passive: true }
    );
  }

  // Header compact on scroll (collapses quickly)
  const header = document.querySelector(".header");
  if (header) {
    const THRESHOLD_PX = 20;

    const onScroll = () => {
      header.classList.toggle("isCompact", window.scrollY > THRESHOLD_PX);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  // Footer year
  const yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  // Count-up (Impact page + Home quick stats)
  const counters = qsa("[data-count]");
  const prefersReduced =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const animate = (el) => {
    const target = Number(el.getAttribute("data-target") || "0");
    if (!Number.isFinite(target)) return;

    if (prefersReduced) {
      el.textContent = target.toLocaleString();
      return;
    }

    const duration = 900;
    const start = performance.now();

    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = t * (2 - t); // easeOutQuad
      const val = Math.floor(target * eased);
      el.textContent = val.toLocaleString();
      if (t < 1) requestAnimationFrame(tick);
    };

    requestAnimationFrame(tick);
  };

  if (counters.length) {
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((e) => {
            if (e.isIntersecting) {
              animate(e.target);
              io.unobserve(e.target);
            }
          });
        },
        { threshold: 0.35 }
      );

      counters.forEach((c) => io.observe(c));
    } else {
      counters.forEach(animate);
    }
  }

  // Deals filtering (Browse Deals page)
  const searchInput = document.getElementById("dealSearch");
  const partnerSelect = document.getElementById("partnerFilter");
  const tagSelect = document.getElementById("tagFilter");
  const clearFiltersBtn = document.getElementById("clearFilters");
  const noResults = document.getElementById("dealNoResults");
  const dealCards = qsa("[data-deal-card]");

  const normalize = (s) => (s || "").toLowerCase().trim();

  const applyDealsFilter = () => {
    if (!dealCards.length) return;

    const q = normalize(searchInput?.value);
    const partner = normalize(partnerSelect?.value);
    const tag = normalize(tagSelect?.value);

    let visible = 0;

    dealCards.forEach((card) => {
      const name = normalize(card.getAttribute("data-partner"));
      const title = normalize(card.getAttribute("data-title"));
      const tags = normalize(card.getAttribute("data-tags"));

      const matchQ = !q || name.includes(q) || title.includes(q) || tags.includes(q);
      const matchPartner = !partner || partner === "all" || name === partner;
      const matchTag =
        !tag || tag === "all" || tags.split(",").map((t) => t.trim()).includes(tag);

      const show = matchQ && matchPartner && matchTag;
      card.style.display = show ? "" : "none";
      if (show) visible += 1;
    });

    if (noResults) noResults.hidden = visible !== 0;
  };

  if (dealCards.length) {
    [searchInput, partnerSelect, tagSelect].forEach((el) => {
      if (!el) return;
      el.addEventListener("input", applyDealsFilter);
      el.addEventListener("change", applyDealsFilter);
    });

    if (clearFiltersBtn) {
      clearFiltersBtn.addEventListener("click", () => {
        if (searchInput) searchInput.value = "";
        if (partnerSelect) partnerSelect.value = "all";
        if (tagSelect) tagSelect.value = "all";
        applyDealsFilter();
        if (searchInput) searchInput.focus({ preventScroll: true });
      });
    }

    applyDealsFilter();
  }

  // Impact calculator (Impact page)
  const calcForm = document.getElementById("calcForm");
  const outMeals = document.getElementById("outMeals");
  const outFood = document.getElementById("outFood");
  const outCo2 = document.getElementById("outCo2");
  const outSaved = document.getElementById("outSaved");
  const calcReset = document.getElementById("calcReset");

  if (calcForm && outMeals && outFood && outCo2 && outSaved) {
    const fmt1 = (n) => n.toLocaleString(undefined, { maximumFractionDigits: 1 });
    const storeKey = "lastbite_calc_v1";

    const inputIds = ["orders", "kgPerOrder", "co2Factor", "avgSaved"];
    const inputs = inputIds
      .map((id) => document.getElementById(id))
      .filter((el) => el && el instanceof HTMLInputElement);

    const defaults = Object.fromEntries(inputs.map((i) => [i.id, i.value]));

    const readNum = (id) => {
      const raw = Number(document.getElementById(id)?.value ?? 0);
      return Number.isFinite(raw) ? raw : 0;
    };

    const persist = () => {
      try {
        const payload = Object.fromEntries(inputs.map((i) => [i.id, i.value]));
        localStorage.setItem(storeKey, JSON.stringify(payload));
      } catch {
        // ignore (private mode / storage disabled)
      }
    };

    const restore = () => {
      try {
        const saved = JSON.parse(localStorage.getItem(storeKey) || "null");
        if (!saved || typeof saved !== "object") return;
        inputs.forEach((i) => {
          if (saved[i.id] != null) i.value = String(saved[i.id]);
        });
      } catch {
        // ignore
      }
    };

    const runCalc = () => {
      const orders = Math.max(0, readNum("orders"));
      const kgPerOrder = Math.max(0, readNum("kgPerOrder"));
      const co2Factor = Math.max(0, readNum("co2Factor"));
      const avgSaved = Math.max(0, readNum("avgSaved"));

      const meals = orders;
      const foodKg = orders * kgPerOrder;
      const co2Kg = foodKg * co2Factor;
      const saved = orders * avgSaved;

      outMeals.textContent = `${meals.toLocaleString()} meals`;
      outFood.textContent = `${fmt1(foodKg)} kg`;
      outCo2.textContent = `${fmt1(co2Kg)} kg CO₂`;
      outSaved.textContent = `$${saved.toLocaleString()}`;
    };

    restore();
    runCalc();

    calcForm.addEventListener("submit", (e) => {
      e.preventDefault();
      runCalc();
      persist();
    });

    inputs.forEach((i) => {
      i.addEventListener("input", () => {
        runCalc();
        persist();
      });
      i.addEventListener("change", () => {
        runCalc();
        persist();
      });
    });

    if (calcReset) {
      calcReset.addEventListener("click", () => {
        inputs.forEach((i) => {
          if (defaults[i.id] != null) i.value = String(defaults[i.id]);
        });
        runCalc();
        persist();
        const first = document.getElementById("orders");
        if (first) first.focus({ preventScroll: true });
      });
    }
  }

  // Simple demo waitlist forms (Home + Mission)
  const wireWaitlist = (formId, msgId) => {
    const form = document.getElementById(formId);
    const msg = document.getElementById(msgId);
    if (!form || !msg) return;

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      msg.textContent =
        "Submitted (demo). Connect this form to a backend or form service when you go live.";
      form.reset();
    });
  };

  wireWaitlist("waitlistForm", "waitlistMsg");
  wireWaitlist("missionWaitlistForm", "missionWaitlistMsg");
})();