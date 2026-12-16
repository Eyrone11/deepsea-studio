// Shared code for Moorings (boater booking page + harbour dashboard)
import { createPreviewClient, resetPreview, PREVIEW_STAFF } from "./preview.js";

// Browser demo of Moorings for the deep.sea portfolio. The real app runs on
// Laravel; this copy keeps a pretend database in the visitor's own browser.
export const MARINA = {
  name: "Saltmarsh Quay",
  place: "a small fictional marina",
  phone: "Harbour office · VHF channel 80",
};
export const preview = true;
export const configured = true;
export const db = createPreviewClient();

if (preview) {
  const bar = document.createElement("div");
  bar.className = "preview-bar";
  bar.innerHTML = `<b>Browser demo</b> · Bookings are saved only in your browser. The real Moorings runs on Laravel.
    Harbour staff login: <code>${PREVIEW_STAFF.email}</code> / <code>${PREVIEW_STAFF.password}</code>
    <button type="button">Reset demo</button>`;
  bar.querySelector("button").onclick = () => { resetPreview(); location.reload(); };
  document.body.prepend(bar);
}

// ---------- helpers ----------
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const todayISO = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD, local time
export function addDays(iso, n) {
  const d = new Date(iso + "T12:00");
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString("en-CA");
}
export const nightsBetween = (a, b) => Math.round((new Date(b + "T12:00") - new Date(a + "T12:00")) / 86400000);
export const niceDate = (iso, opts = { weekday: "short", day: "numeric", month: "short" }) =>
  new Date(iso + "T12:00").toLocaleDateString("en-GB", opts);
export const money = (pence) =>
  "£" + (pence / 100).toLocaleString("en-GB", { minimumFractionDigits: pence % 100 ? 2 : 0, maximumFractionDigits: 2 });

export const STATUS = {
  confirmed: "Confirmed",
  arrived: "Arrived",
  departed: "Departed",
  cancelled: "Cancelled",
};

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
  el._t = setTimeout(() => (el.className = ""), 4000);
}

// Turn database errors into plain English
export function friendly(error) {
  const m = error?.message || String(error);
  if (m.includes("moorings_no_double_booking")) return "Sorry, someone has just booked that berth for those nights. Please search again.";
  if (m.includes("moorings_stay_length")) return "Stays can be 1 to 14 nights.";
  if (m.includes("Invalid login credentials")) return "That email and password don't match.";
  if (m.includes("Email not confirmed")) return "Please confirm your email first. Check your inbox.";
  if (m.includes("Password should be")) return "Please use a password of at least 6 characters.";
  if (m.toLowerCase().includes("failed to fetch")) return "Can't reach the booking system. Check your connection.";
  return m;
}

// ---------- auth ----------
export async function currentUser() {
  if (!db) return null;
  const { data } = await db.auth.getSession();
  return data.session?.user ?? null;
}

export async function isStaff() {
  if (!db) return false;
  const { data } = await db.rpc("moorings_is_staff");
  return data === true;
}

export async function signIn(email, password) {
  const { error } = await db.auth.signInWithPassword({ email, password });
  if (error) throw error;
}

export async function signUp(email, password) {
  const here = location.origin + location.pathname;
  const { data, error } = await db.auth.signUp({ email, password, options: { emailRedirectTo: here } });
  if (error) throw error;
  return Boolean(data.session); // false = needs email confirmation first
}

export async function signOut() {
  await db.auth.signOut();
}
