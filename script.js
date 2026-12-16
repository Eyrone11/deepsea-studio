const nav = document.querySelector(".nav");
const navToggle = document.getElementById("navToggle");
const navLinks = document.getElementById("navLinks");

window.addEventListener("scroll", () => {
  nav.classList.toggle("scrolled", window.scrollY > 20);
});

navToggle.addEventListener("click", () => {
  navToggle.classList.toggle("open");
  navLinks.classList.toggle("open");
});

navLinks.querySelectorAll("a").forEach((link) =>
  link.addEventListener("click", () => {
    navToggle.classList.remove("open");
    navLinks.classList.remove("open");
  })
);

const revealObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("visible");
        revealObserver.unobserve(entry.target);
      }
    });
  },
  { threshold: 0.15 }
);
document.querySelectorAll(".reveal").forEach((el, i) => {
  el.style.transitionDelay = `${(i % 4) * 80}ms`;
  revealObserver.observe(el);
});

const countObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const el = entry.target;
      const target = Number(el.dataset.count);
      const start = performance.now();
      const duration = 1400;
      const tick = (now) => {
        const progress = Math.min((now - start) / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        el.textContent = Math.round(target * eased) + (progress === 1 && el.dataset.suffix ? el.dataset.suffix : "");
        if (progress < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      countObserver.unobserve(el);
    });
  },
  { threshold: 0.6 }
);
document.querySelectorAll("[data-count]").forEach((el) => countObserver.observe(el));

const quotes = [
  { text: "“They felt like part of our team from day one. Our new site loads twice as fast and sign-ups are up 40%.”", author: "Maya R. — Head of Product, Fieldnote" },
  { text: "“The clearest process we've ever had with an agency. Weekly demos meant zero surprises at launch.”", author: "Daniel K. — Founder, Harbor Coffee" },
  { text: "“Their design system cut our feature build time in half. Our engineers actually enjoy using it.”", author: "Priya S. — CTO, Pulse Health" },
];
const quoteText = document.getElementById("quoteText");
const quoteAuthor = document.getElementById("quoteAuthor");
const quoteDots = document.getElementById("quoteDots");
let quoteIndex = 0;
let quoteTimer;

const showQuote = (i) => {
  quoteIndex = i;
  quoteText.style.opacity = 0;
  quoteAuthor.style.opacity = 0;
  setTimeout(() => {
    quoteText.textContent = quotes[i].text;
    quoteAuthor.textContent = quotes[i].author;
    quoteText.style.opacity = 1;
    quoteAuthor.style.opacity = 1;
  }, 300);
  [...quoteDots.children].forEach((d, j) => d.classList.toggle("active", j === i));
};

const startQuotes = () => {
  clearInterval(quoteTimer);
  quoteTimer = setInterval(() => showQuote((quoteIndex + 1) % quotes.length), 6000);
};

if (quoteDots) quotes.forEach((_, i) => {
  const dot = document.createElement("button");
  dot.setAttribute("aria-label", `Show testimonial ${i + 1}`);
  if (i === 0) dot.classList.add("active");
  dot.addEventListener("click", () => {
    showQuote(i);
    startQuotes();
  });
  quoteDots.appendChild(dot);
});
if (quoteDots) startQuotes();

/* ---------- Plot your dive: step-by-step contact form ---------- */
const form = document.getElementById("contactForm");
const formStatus = document.getElementById("formStatus");

if (form) {
  const steps = [...form.querySelectorAll(".plot__step")];
  const tabs = [...form.querySelectorAll(".plot__tabs li")];
  const back = document.getElementById("plotBack");
  const next = document.getElementById("plotNext");
  const send = document.getElementById("plotSend");
  const skip = document.getElementById("plotSkip");
  const marks = [...form.querySelectorAll("#sonarMarks circle")];
  const links = document.getElementById("sonarLinks");
  const markCount = document.getElementById("markCount");
  let step = 0;

  const picked = (i) => (i > 2 ? [] : [...steps[i].querySelectorAll('[aria-pressed="true"]')].map((b) => b.textContent));

  function drawSonar() {
    const chosen = [0, 1, 2].flatMap(picked);
    links.innerHTML = "";
    marks.forEach((m) => {
      const on = chosen.includes(m.dataset.mark);
      m.classList.toggle("on", on);
      if (on) {
        const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
        p.setAttribute("d", `M${m.getAttribute("cx")} ${m.getAttribute("cy")} L470 80`);
        links.appendChild(p);
      }
    });
    markCount.textContent = chosen.length;
    document.getElementById("markWord").textContent = chosen.length === 1 ? "mark" : "marks";
    form.classList.toggle("has-goal", picked(2).length > 0);
  }

  function show(i) {
    step = i;
    steps.forEach((s, n) => s.classList.toggle("is-on", n === i));
    tabs.forEach((t, n) => { t.classList.toggle("on", n === i); t.classList.toggle("done", n < i); });
    back.classList.toggle("show", i > 0);
    next.classList.toggle("show", i < 3);
    send.classList.toggle("show", i === 3);
    skip.classList.toggle("show", i < 3);
    next.disabled = picked(i).length === 0;
    formStatus.textContent = "";
    if (i === 3) steps[3].querySelector("input").focus({ preventScroll: true });
  }

  form.querySelectorAll(".chips").forEach((group) => {
    group.querySelectorAll("button").forEach((btn) => {
      btn.setAttribute("aria-pressed", "false");
      btn.addEventListener("click", () => {
        const on = btn.getAttribute("aria-pressed") !== "true";
        if (!group.hasAttribute("data-multi")) group.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", "false"));
        btn.setAttribute("aria-pressed", String(on));
        document.getElementById(group.dataset.field).value = [...group.querySelectorAll('[aria-pressed="true"]')].map((b) => b.textContent).join(", ");
        next.disabled = picked(step).length === 0;
        drawSonar();
      });
    });
  });

  next.addEventListener("click", () => show(step + 1));
  back.addEventListener("click", () => show(step - 1));
  skip.addEventListener("click", () => show(3));
  show(0);

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    let valid = true;
    form.querySelectorAll("[required]").forEach((field) => {
      const ok = field.checkValidity() && field.value.trim() !== "";
      field.classList.toggle("invalid", !ok);
      if (!ok) valid = false;
    });
    formStatus.classList.add("err");
    if (!valid) { formStatus.textContent = "Please add your name and a valid email."; return; }
    // Netlify Forms only works once the site is online (not when opened as a local file)
    if (location.protocol === "file:") { formStatus.textContent = "The form works once the site is live on Netlify."; return; }

    send.disabled = true;
    formStatus.classList.remove("err");
    formStatus.textContent = "Sending…";
    try {
      const res = await fetch("/", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(new FormData(form)).toString(),
      });
      if (!res.ok) throw new Error(`Netlify Forms returned ${res.status}`);
      form.classList.add("sent");
      formStatus.textContent = "Chart received. We'll reply within one business day.";
    } catch (err) {
      console.error(err);
      formStatus.classList.add("err");
      formStatus.textContent = "Sorry, something went wrong. Please try again in a moment.";
    } finally {
      send.disabled = false;
    }
  });
}

/* ---------- Descent: the submarine follows the dive line as you scroll ---------- */
const descent = document.getElementById("descent");
const divePath = document.getElementById("d-path");
const sub = document.getElementById("d-sub");
if (descent && divePath && sub) {
  const total = divePath.getTotalLength();
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let ticking = false;
  const place = () => {
    ticking = false;
    const r = descent.getBoundingClientRect();
    const vh = window.innerHeight;
    // 0 when the picture enters the bottom of the screen, 1 when it reaches the upper third
    let t = still ? 1 : (vh - r.top) / (vh * 0.75 + r.height * 0.2);
    t = Math.min(1, Math.max(0, t)) * 0.9;
    const a = divePath.getPointAtLength(total * t);
    const b = divePath.getPointAtLength(Math.min(total, total * t + 2));
    const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    sub.setAttribute("transform", `translate(${a.x} ${a.y}) rotate(${angle * 0.6}) scale(-1 1)`);
  };
  window.addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(place); } }, { passive: true });
  window.addEventListener("resize", place);
  place();
}

// Draw the tick marks on the hero depth chart
const chartTicks = document.getElementById("chartTicks");
if (chartTicks) {
  const ns = "http://www.w3.org/2000/svg";
  for (let y = 30; y <= 530; y += 10) {
    const major = (y - 30) % 50 === 0;
    const line = document.createElementNS(ns, "line");
    line.setAttribute("x1", 470);
    line.setAttribute("x2", major ? 462 : 466);
    line.setAttribute("y1", y);
    line.setAttribute("y2", y);
    chartTicks.appendChild(line);
  }
}

document.getElementById("year").textContent = new Date().getFullYear();

// ---------- Scroll anchor: sinks on a chain as you scroll, shows depth ----------
(() => {
  const anchor = document.createElement("a");
  anchor.href = "#top";
  anchor.className = "anchor";
  anchor.setAttribute("aria-label", "Back to top");
  anchor.innerHTML = `
    <span class="anchor__chain" aria-hidden="true"></span>
    <span class="anchor__depth" aria-hidden="true">0 m</span>
    <svg class="anchor__icon" viewBox="0 0 40 52" aria-hidden="true">
      <circle cx="20" cy="6" r="4" />
      <line x1="20" y1="10" x2="20" y2="46" />
      <line x1="10" y1="17" x2="30" y2="17" />
      <path d="M4 30 C 4 42, 12 47, 20 47 C 28 47, 36 42, 36 30" />
      <path d="M1 33 L4 28 L8 32" />
      <path d="M39 33 L36 28 L32 32" />
    </svg>`;
  document.body.appendChild(anchor);

  const chain = anchor.querySelector(".anchor__chain");
  const icon = anchor.querySelector(".anchor__icon");
  const depth = anchor.querySelector(".anchor__depth");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const MAX_DEPTH = 4000;

  let lastY = window.scrollY;
  let angle = 0;      // current swing angle
  let velocity = 0;   // angular velocity
  let ticking = false;

  const frame = () => {
    const vh = window.innerHeight;
    const max = Math.max(1, document.documentElement.scrollHeight - vh);
    const p = Math.min(1, Math.max(0, window.scrollY / max));
    const top = 96, bottom = vh - 80;
    const y = top + p * (bottom - top);

    chain.style.height = `${y}px`;
    depth.style.top = `${Math.max(top - 40, y - 80)}px`;
    depth.textContent = p === 0 ? "0 m" : `−${Math.round(p * MAX_DEPTH).toLocaleString()} m`;

    // swing: scrolling pushes the anchor, a spring pulls it back to hanging straight
    if (!reduce) {
      const dy = window.scrollY - lastY;
      velocity += -dy * 0.04;
      velocity += -angle * 0.06;   // spring
      velocity *= 0.86;            // damping
      angle = Math.max(-22, Math.min(22, angle + velocity));
    }
    lastY = window.scrollY;
    icon.style.transform = `translate(-50%, ${y}px) rotate(${angle.toFixed(2)}deg)`;

    if (Math.abs(angle) > 0.05 || Math.abs(velocity) > 0.05) {
      requestAnimationFrame(frame);
    } else {
      angle = 0; velocity = 0;
      icon.style.transform = `translate(-50%, ${y}px)`;
      ticking = false;
    }
  };

  const kick = () => {
    if (!ticking) { ticking = true; requestAnimationFrame(frame); }
  };
  window.addEventListener("scroll", kick, { passive: true });
  window.addEventListener("resize", kick);
  ticking = true;
  frame();
})();

// ---------- Seabed: a sonar-style cross-section drawn at the bottom of the page ----------
(() => {
  const svg = document.querySelector("svg.seabed");
  if (!svg) return;
  const W = 1440, H = 260;
  // seeded random so the seabed looks the same on every visit
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  // seabed surface: a few long swells plus fine roughness
  const step = 6, pts = [];
  let rough = 0;
  for (let x = 0; x <= W; x += step) {
    rough = rough * 0.82 + (rand() - 0.5) * 2.4;
    const y = 138
      + 16 * Math.sin(x / 210 + 0.6)
      + 9 * Math.sin(x / 83 + 2.1)
      + 22 * Math.exp(-Math.pow((x - 1010) / 120, 2)) * -1   // a ridge
      + 14 * Math.exp(-Math.pow((x - 420) / 70, 2))          // a trench
      + rough;
    pts.push([x, y]);
  }
  const line = (arr) => arr.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y.toFixed(1)}`).join("");
  const surface = line(pts);

  // sediment layers: follow the surface, flattening with depth
  let layers = "";
  for (let k = 1; k <= 8; k++) {
    const flat = k / 9;
    const lp = pts.map(([x, y]) => [x, y + k * 13 + k * k * 0.8 - (y - 138) * flat + Math.sin(x / (60 + k * 9) + k) * 1.5]);
    layers += `<path class="layer" style="opacity:${(1 - k / 10).toFixed(2)}" d="${line(lp)}"/>`;
  }

  // fine sand grain, denser just below the surface
  let grain = "";
  for (let i = 0; i < 520; i++) {
    const idx = Math.floor(rand() * pts.length);
    const [x, y] = pts[idx];
    const depth = Math.pow(rand(), 2.2) * (H - y);
    grain += `<circle class="grain" cx="${(x + rand() * step).toFixed(1)}" cy="${(y + 2 + depth).toFixed(1)}" r="${(0.4 + rand() * 0.6).toFixed(2)}"/>`;
  }

  // depth soundings above the seabed, like a nautical chart
  let soundings = "";
  [150, 300, 560, 760, 1180, 1300].forEach((x) => {
    const y = pts[Math.round(x / step)][1];
    const metres = Math.round(3990 + (y - 138) * 6.5);
    soundings += `<line class="sounding-tick" x1="${x}" x2="${x}" y1="${(y - 6).toFixed(1)}" y2="${(y - 2).toFixed(1)}"/>
      <text class="sounding" x="${x}" y="${(y - 12).toFixed(1)}" text-anchor="middle">${metres.toLocaleString("en-US")}</text>`;
  });

  // survey label on the ridge
  const rx = 1010, ry = pts[Math.round(rx / step)][1];
  const label = `<line class="leader" x1="${rx}" x2="${rx}" y1="${(ry - 6).toFixed(1)}" y2="${(ry - 62).toFixed(1)}"/>
    <circle cx="${rx}" cy="${ry.toFixed(1)}" r="2.5" fill="var(--glow)"/>
    <text class="label" x="${rx + 10}" y="${(ry - 56).toFixed(1)}">SEABED · −4,000 m</text>`;

  svg.innerHTML = `
    <defs>
      <linearGradient id="seabedFill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#1d2a2f"/><stop offset="1" stop-color="#121b1f"/>
      </linearGradient>
      <linearGradient id="scanFade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#3ee0c8" stop-opacity="0"/><stop offset="1" stop-color="#3ee0c8" stop-opacity=".55"/>
      </linearGradient>
    </defs>
    <path class="floor" d="${surface} L${W} ${H} L0 ${H} Z"/>
    ${layers}${grain}
    <path class="surface" d="${surface}"/>
    ${soundings}${label}
    <g class="scan"><line x1="0" x2="0" y1="40" y2="${H}"/></g>`;
})();
