// Shared code for the Tidewatch app (diver app + crew dashboard)
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_URL, SUPABASE_ANON_KEY, SHOP } from "./config.js";

export { SHOP };
export const configured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
export const db = configured ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

// ---------- small helpers ----------
export const $ = (sel, root = document) => root.querySelector(sel);
export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const todayISO = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD in local time
export const niceDate = (iso, opts = { weekday: "long", day: "numeric", month: "long" }) =>
  new Date(iso + "T12:00").toLocaleDateString(undefined, opts);
export const num = (v) => (v === null || v === undefined || v === "" ? null : Number(v));

export function toast(msg, isError = false) {
  let el = $("#toast");
  if (!el) {
    el = document.createElement("div");
    el.id = "toast";
    el.setAttribute("role", "status");
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.className = isError ? "show error" : "show";
  clearTimeout(el._t);
  el._t = setTimeout(() => (el.className = ""), 3500);
}

// ---------- auth ----------
export async function currentUser() {
  if (!db) return null;
  const { data } = await db.auth.getSession();
  return data.session?.user ?? null;
}

export async function myProfile() {
  const user = await currentUser();
  if (!user) return null;
  const { data } = await db.from("profiles").select("display_name, role").eq("id", user.id).maybeSingle();
  return { user, name: data?.display_name || user.email, role: data?.role || "diver" };
}

// Wires up the shared sign-in / sign-up dialog. Calls onChange() after auth changes.
export function setupAuthDialog(onChange) {
  const dialog = $("#authDialog");
  const form = $("#authForm");
  const err = $("#authErr");
  let mode = "signin";

  const setMode = (m) => {
    mode = m;
    $("#authTitle").textContent = m === "signin" ? "Sign in" : "Create an account";
    $("#authSubmit").textContent = m === "signin" ? "Sign in" : "Create account";
    $("#nameRow").hidden = m === "signin";
    $("#authSwitch").innerHTML =
      m === "signin" ? 'New here? <button type="button" class="linkbtn">Create an account</button>'
                     : 'Already have an account? <button type="button" class="linkbtn">Sign in</button>';
    err.textContent = "";
  };
  $("#authSwitch").addEventListener("click", (e) => {
    if (e.target.matches("button")) setMode(mode === "signin" ? "signup" : "signin");
  });
  $("#authCancel").addEventListener("click", () => dialog.close());

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    err.textContent = "";
    const email = form.email.value.trim();
    const password = form.password.value;
    if (!email || password.length < 8) {
      err.textContent = "Enter your email and a password of at least 8 characters.";
      return;
    }
    const btn = $("#authSubmit");
    btn.disabled = true;
    try {
      if (mode === "signin") {
        const { error } = await db.auth.signInWithPassword({ email, password });
        if (error) throw error;
        dialog.close();
        toast("Signed in");
      } else {
        const { data, error } = await db.auth.signUp({
          email, password,
          options: { data: { display_name: form.display_name.value.trim() || undefined } },
        });
        if (error) throw error;
        dialog.close();
        toast(data.session ? "Account created" : "Check your email to confirm your account, then sign in.");
      }
      onChange?.();
    } catch (ex) {
      err.textContent = ex.message || "Something went wrong. Please try again.";
    } finally {
      btn.disabled = false;
    }
  });

  return {
    open(m = "signin") { form.reset(); setMode(m); dialog.showModal(); },
  };
}

export async function signOut() {
  await db?.auth.signOut();
  toast("Signed out");
}

// ---------- tides ----------
const toHours = (t) => { const [h, m] = String(t).split(":").map(Number); return h + (m || 0) / 60; };
export const fmtHour = (h) => {
  const t = ((h % 24) + 24) % 24;
  let hh = Math.floor(t), mm = Math.round((t - hh) * 60);
  if (mm === 60) { hh = (hh + 1) % 24; mm = 0; }
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
};

// Height at hour h, eased (cosine) between the crew's high/low points
export function tideModel(points) {
  const pts = (points || [])
    .filter((p) => p && p.time && Number.isFinite(Number(p.height)))
    .map((p) => ({ h: toHours(p.time), m: Number(p.height), type: p.type }))
    .sort((a, b) => a.h - b.h);
  // Before the first / after the last posted tide, keep the rhythm going by
  // mirroring the neighbouring interval, so the curve doesn't go flat.
  const ext = pts.length >= 2
    ? [{ h: 2 * pts[0].h - pts[1].h, m: pts[1].m }, ...pts,
       { h: 2 * pts[pts.length - 1].h - pts[pts.length - 2].h, m: pts[pts.length - 2].m }]
    : pts;
  const at = (h) => {
    if (!ext.length) return null;
    if (h <= ext[0].h) return ext[0].m;
    if (h >= ext[ext.length - 1].h) return ext[ext.length - 1].m;
    for (let i = 0; i < ext.length - 1; i++) {
      const a = ext[i], b = ext[i + 1];
      if (h >= a.h && h <= b.h) {
        const t = (h - a.h) / (b.h - a.h || 1);
        return a.m + (b.m - a.m) * (1 - Math.cos(Math.PI * t)) / 2;
      }
    }
    return null;
  };
  return { pts, at };
}

export function renderTide(svg, points, nowHour) {
  const { pts, at } = tideModel(points);
  if (pts.length < 2) {
    svg.innerHTML = `<text x="300" y="100" text-anchor="middle" class="axis">Tide times not posted yet</text>`;
    return null;
  }
  const W = 600, H = 200, pad = { l: 34, r: 22, t: 14, b: 24 };
  const maxM = Math.max(2, Math.ceil(Math.max(...pts.map((p) => p.m)) + 0.2));
  const minM = Math.min(0, Math.floor(Math.min(...pts.map((p) => p.m))));
  const x = (h) => pad.l + (h / 24) * (W - pad.l - pad.r);
  const y = (m) => pad.t + (1 - (m - minM) / (maxM - minM)) * (H - pad.t - pad.b);
  let d = "";
  for (let h = 0; h <= 24; h += 0.25) d += (h ? "L" : "M") + x(h).toFixed(1) + " " + y(at(h)).toFixed(1);
  let grid = "";
  [0, 6, 12, 18, 24].forEach((h) => {
    grid += `<line x1="${x(h)}" x2="${x(h)}" y1="${pad.t}" y2="${y(minM)}" stroke="#e3e9ee"/>`;
    grid += `<text class="axis" x="${x(h)}" y="${H - 6}" text-anchor="middle">${fmtHour(h)}</text>`;
  });
  for (let m = minM; m <= maxM; m++) grid += `<text class="axis" x="${pad.l - 6}" y="${y(m) + 3}" text-anchor="end">${m} m</text>`;
  let now = "";
  if (nowHour !== undefined) {
    now = `<line x1="${x(nowHour)}" x2="${x(nowHour)}" y1="${pad.t}" y2="${y(minM)}" stroke="#0e9488" stroke-dasharray="4 4"/>
           <circle cx="${x(nowHour)}" cy="${y(at(nowHour))}" r="6" fill="#0e9488" stroke="#fff" stroke-width="2"/>`;
  }
  svg.innerHTML = `${grid}
    <path d="${d} L${x(24)} ${y(minM)} L${x(0)} ${y(minM)} Z" fill="rgba(11,107,203,.10)"/>
    <path d="${d}" fill="none" stroke="#0b6bcb" stroke-width="2.5"/>${now}`;
  return { pts, at };
}
