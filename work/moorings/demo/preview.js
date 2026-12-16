// ============================================================
// Local preview mode for Moorings.
// Used only when the app is opened on this computer (localhost).
// It pretends to be Supabase and keeps everything in this browser
// (localStorage), following the same rules as schema.sql:
// no double bookings, prices worked out here, boaters only see
// their own bookings, only harbour staff manage berths.
// Nothing is sent anywhere.
// ============================================================

const KEY = "moorings-demo-v2";
export const PREVIEW_STAFF = { email: "harbour@saltmarsh.test", password: "harbour-demo-1" };

const iso = (d) => d.toLocaleDateString("en-CA");
const today = () => iso(new Date());
const plus = (s, n) => { const d = new Date(s + "T12:00"); d.setDate(d.getDate() + n); return iso(d); };
const nights = (a, b) => Math.round((new Date(b + "T12:00") - new Date(a + "T12:00")) / 86400000);
const ref = () => "MO-" + Math.random().toString(16).slice(2, 8).toUpperCase();
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));

function seed() {
  const berths = [
    ["A1", "A", 7, 2800, true], ["A2", "A", 7, 2800, true], ["A3", "A", 8, 3000, true], ["A4", "A", 8, 3000, false],
    ["B1", "B", 10, 3800, true], ["B2", "B", 10, 3800, true], ["B3", "B", 12, 4200, true], ["B4", "B", 12, 4200, true],
    ["C1", "C", 15, 5500, true], ["C2", "C", 15, 5500, true], ["C3", "C", 18, 6400, true], ["D1", "D", 25, 8500, true],
  ].map(([code, pontoon, max_length_m, price_per_night_pence, has_power], i) =>
    ({ id: i + 1, code, pontoon, max_length_m, price_per_night_pence, has_power, is_open: true }));

  const staffId = "staff-preview";
  const guestId = "guest-preview";
  const t = today();
  const sample = [
    // berth, boat, length, skipper, phone, from (days), nights, status
    [5, "Sea Biscuit", 9.5, "Ann Marlow", "07700 900123", -1, 3, "arrived"],
    [1, "Little Auk", 6.5, "Tom Reyes", "", 0, 2, "confirmed"],
    [9, "Northern Light", 14, "Priya Shah", "07700 900456", -2, 2, "arrived"],
    [7, "Kittiwake", 11, "Sam Oduya", "", 1, 4, "confirmed"],
    [2, "Puffin", 6, "Lee Chan", "", 2, 1, "confirmed"],
    [6, "Driftwood", 9, "Maya Ross", "07700 900789", 3, 5, "confirmed"],
    [12, "Albatross", 22, "Jonas Berg", "", 5, 3, "confirmed"],
    [10, "Gannet", 13.5, "Ade Cole", "", 0, 6, "confirmed"],
    [3, "Wren", 7.5, "Isla Grey", "", 8, 2, "confirmed"],
    [8, "Fulmar", 11.5, "Ravi Nair", "", 10, 3, "confirmed"],
    [11, "Storm Petrel", 17, "Elena Voss", "", 4, 2, "confirmed"],
  ];
  const bookings = sample.map(([berth_id, boat_name, boat_length_m, skipper_name, phone, from, n, status], i) => {
    const b = berths.find((x) => x.id === berth_id);
    const arrive = plus(t, from);
    return {
      id: i + 1, reference: ref(), berth_id, user_id: guestId, boat_name, boat_length_m, skipper_name,
      phone: phone || null, arrive, depart: plus(arrive, n), total_pence: n * b.price_per_night_pence,
      status, created_at: new Date().toISOString(),
    };
  });
  return {
    berths, bookings, nextId: bookings.length + 1,
    users: [{ id: staffId, email: PREVIEW_STAFF.email, password: PREVIEW_STAFF.password }],
    staff: [staffId],
    session: null,
  };
}

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || seed(); } catch { return seed(); }
}
let state = load();
const save = () => localStorage.setItem(KEY, JSON.stringify(state));
save();

export function resetPreview() {
  localStorage.removeItem(KEY);
  state = seed();
  save();
}

const me = () => state.session?.user ?? null;
const isStaff = () => Boolean(me() && state.staff.includes(me().id));
const err = (message) => ({ data: null, error: { message } });
const ok = (data) => ({ data, error: null });
const live = (k) => k.status !== "cancelled";
const overlaps = (a1, d1, a2, d2) => a1 < d2 && a2 < d1;

// ---------- a tiny stand-in for supabase.from(...) ----------
class Query {
  constructor(table) { this.table = table; this.filters = []; this.sorts = []; this.op = "select"; }
  select(cols = "*") { this.cols = cols; if (this.op === "select") this.op = "select"; else this.returning = true; return this; }
  insert(row) { this.op = "insert"; this.row = row; return this; }
  update(patch) { this.op = "update"; this.patch = patch; return this; }
  eq(c, v) { this.filters.push((r) => String(r[c]) === String(v)); return this; }
  neq(c, v) { this.filters.push((r) => String(r[c]) !== String(v)); return this; }
  lt(c, v) { this.filters.push((r) => r[c] < v); return this; }
  gt(c, v) { this.filters.push((r) => r[c] > v); return this; }
  gte(c, v) { this.filters.push((r) => r[c] >= v); return this; }
  order(c, o = {}) { this.sorts.push([c, o.ascending !== false]); return this; }
  limit(n) { this.max = n; return this; }
  single() { this.one = true; return this; }
  then(resolve, reject) { try { resolve(this.run()); } catch (e) { reject ? reject(e) : resolve(err(e.message)); } }

  visible(rows) {
    if (this.table === "moorings_bookings") {
      if (!me()) return null; // not signed in: no access at all
      return isStaff() ? rows : rows.filter((r) => r.user_id === me().id);
    }
    return rows;
  }
  shape(rows) {
    let out = rows.filter((r) => this.filters.every((f) => f(r)));
    for (const [c, asc] of [...this.sorts].reverse()) out = [...out].sort((a, b) => (a[c] < b[c] ? -1 : a[c] > b[c] ? 1 : 0) * (asc ? 1 : -1));
    if (this.max) out = out.slice(0, this.max);
    if (this.cols?.includes("moorings_berths(")) out = out.map((r) => ({ ...r, moorings_berths: state.berths.find((b) => b.id === r.berth_id) }));
    return out.map((r) => ({ ...r }));
  }
  run() {
    const table = this.table === "moorings_berths" ? state.berths : state.bookings;
    if (this.op === "select") {
      const rows = this.visible(table);
      if (rows === null) return err("permission denied for table moorings_bookings");
      const out = this.shape(rows);
      return ok(this.one ? out[0] ?? null : out);
    }
    if (this.op === "insert") return this.insertBooking();
    if (this.op === "update") return this.table === "moorings_berths" ? this.updateBerths() : this.updateBookings();
    return err("Not supported in preview");
  }
  insertBooking() {
    if (!me()) return err("permission denied for table moorings_bookings");
    const r = { ...this.row };
    const b = state.berths.find((x) => x.id === Number(r.berth_id));
    if (!b || !b.is_open) return err("That berth is not available.");
    if (Number(r.boat_length_m) > b.max_length_m) return err(`Your boat is too long for berth ${b.code}.`);
    const n = nights(r.arrive, r.depart);
    if (!(n >= 1 && n <= 14)) return err("moorings_stay_length");
    if (!isStaff() && r.arrive < today()) return err("Arrival date is in the past.");
    if (state.bookings.some((k) => k.berth_id === b.id && live(k) && overlaps(k.arrive, k.depart, r.arrive, r.depart)))
      return err("conflicting key value violates exclusion constraint \"moorings_no_double_booking\"");
    const row = {
      id: state.nextId++, reference: ref(), berth_id: b.id, user_id: me().id,
      boat_name: String(r.boat_name).slice(0, 60), boat_length_m: Number(r.boat_length_m),
      skipper_name: String(r.skipper_name).slice(0, 80), phone: r.phone || null,
      arrive: r.arrive, depart: r.depart, total_pence: n * b.price_per_night_pence, // price set here, never trusted
      status: "confirmed", created_at: new Date().toISOString(),
    };
    state.bookings.push(row); save();
    return ok(this.one ? { ...row } : [{ ...row }]);
  }
  updateBookings() {
    if (!me()) return err("permission denied for table moorings_bookings");
    const rows = this.visible(state.bookings).filter((r) => this.filters.every((f) => f(r)));
    for (const k of rows) {
      if (isStaff()) {
        if (this.patch.status) k.status = this.patch.status;
      } else {
        if (this.patch.status !== "cancelled" || k.status !== "confirmed" || k.arrive <= today())
          return err("Only upcoming bookings can be cancelled. Please call the harbour office.");
        k.status = "cancelled";
      }
    }
    save();
    return ok(rows.map((r) => ({ ...r })));
  }
  updateBerths() {
    if (!isStaff()) return ok([]); // like row-level security: silently nothing
    const rows = state.berths.filter((r) => this.filters.every((f) => f(r)));
    for (const b of rows) {
      if ("price_per_night_pence" in this.patch) b.price_per_night_pence = Number(this.patch.price_per_night_pence);
      if ("is_open" in this.patch) b.is_open = Boolean(this.patch.is_open);
    }
    save();
    return ok(rows.map((r) => ({ ...r })));
  }
}

// ---------- the pretend client ----------
const listeners = [];
const emit = (event) => listeners.forEach((fn) => fn(event, state.session));

export function createPreviewClient() {
  return {
    from: (table) => new Query(table),
    async rpc(name, args = {}) {
      if (name === "moorings_is_staff") return ok(isStaff());
      if (name === "moorings_free_berths") {
        const { p_arrive: a, p_depart: d, p_length: len } = args;
        if (!(d > a)) return ok([]);
        const free = state.berths
          .filter((b) => b.is_open && b.max_length_m >= len)
          .filter((b) => !state.bookings.some((k) => k.berth_id === b.id && live(k) && overlaps(k.arrive, k.depart, a, d)))
          .sort((x, y) => x.max_length_m - y.max_length_m || x.price_per_night_pence - y.price_per_night_pence || x.code.localeCompare(y.code));
        return ok(free.map((b) => ({ ...b })));
      }
      if (name === "moorings_nightly_free") {
        const open = state.berths.filter((b) => b.is_open);
        return ok(Array.from({ length: Math.min(Math.max(args.p_days, 1), 60) }, (_, i) => {
          const night = plus(args.p_from, i);
          const free = open.filter((b) => !state.bookings.some((k) => k.berth_id === b.id && live(k) && night >= k.arrive && night < k.depart)).length;
          return { night, free, total: open.length };
        }));
      }
      return err(`Unknown function ${name}`);
    },
    auth: {
      async getSession() { return ok({ session: state.session }); },
      async signInWithPassword({ email, password }) {
        const u = state.users.find((x) => x.email.toLowerCase() === String(email).toLowerCase());
        if (!u || u.password !== password) return err("Invalid login credentials");
        state.session = { user: { id: u.id, email: u.email } }; save(); emit("SIGNED_IN");
        return ok({ session: state.session });
      },
      async signUp({ email, password }) {
        if (String(password).length < 6) return err("Password should be at least 6 characters.");
        if (state.users.some((x) => x.email.toLowerCase() === String(email).toLowerCase())) return err("User already registered");
        const u = { id: uid(), email, password };
        state.users.push(u);
        state.session = { user: { id: u.id, email: u.email } }; save(); emit("SIGNED_IN");
        return ok({ session: state.session, user: state.session.user }); // no email step in preview
      },
      async signOut() { state.session = null; save(); emit("SIGNED_OUT"); return { error: null }; },
      onAuthStateChange(fn) { listeners.push(fn); return { data: { subscription: { unsubscribe() {} } } }; },
    },
  };
}
