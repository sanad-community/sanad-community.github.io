/*
  SANAD admin page: meetups and their registrations, each university's settings, numbers, and (for admins) the
  website's messages, members (join requests and profiles) and organisers.

  Security does NOT rely on this file: the database's access rules
  decide who may read or change what. This page only shows people what they're allowed to do.
  Every value from the database is escaped before it's put on the page.
*/
(() => {
  "use strict";
  // never work inside someone else's frame (a <meta> CSP can't forbid framing)
  if (window.top !== window.self) { document.body.innerHTML = ""; throw new Error("framed"); }
  const SUPABASE_URL = "https://mcsykbnppqvstavcrrzd.supabase.co";
  const SUPABASE_KEY = "sb_publishable__mkK7bbpu4SJ5B1R8_tRig_SVBFyhir"; // public by design; the access rules protect the data
  const SITE = "https://sanad-community.org";
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  const app = document.getElementById("app");

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" }); // YYYY-MM-DD, Israel time
  const slug = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "meetup";
  const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
  const dateAr = (d, opts = { weekday: "long", day: "numeric", month: "long", year: "numeric" }) =>
    new Date(d + "T12:00:00").toLocaleDateString("ar-PS-u-nu-latn", opts);
  const money = (p) => { p = String(p || "").trim(); return !p ? "" : /[^\d.,\s]/.test(p) ? p : p + " ₪"; };

  const MODES = { default: "حسب إعدادات الجامعة", "in-person": "حضوري", online: "عبر Zoom فقط", hybrid: "حضوري وعبر Zoom" };
  const FOOD_MODES = { default: "حسب إعدادات الجامعة", none: "بدون طعام", single: "وجبة واحدة: نعم أو لا", choices: "عدّة خيارات، لكلٍّ سعره" };

  const S = { user: null, admin: false, unis: [], communities: [], meetups: [], defaults: [], organisers: [], regs: [], tab: location.hash.slice(1) || "upcoming", uniFilter: "" };

  // ---------------------------------------------------------------------------
  // small helpers
  // ---------------------------------------------------------------------------
  let toastTimer;
  function toast(msg, bad) {
    const t = document.getElementById("toast");
    t.textContent = msg;
    t.className = "toast" + (bad ? " bad" : "");
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, bad ? 7000 : 3500);
  }
  // database errors in plain Arabic
  function errText(error) {
    const m = (error && (error.message || "")) + " " + ((error && error.code) || "");
    if (/23505|duplicate/i.test(m)) return "يوجد لقاء آخر لنفس الجامعة في نفس التاريخ.";
    if (/42501|row-level security|permission/i.test(m)) return "ليس لديك صلاحية لهذه الجامعة.";
    if (/too many messages/i.test(m)) return "وصلتم إلى 3 رسائل لهذا اللقاء اليوم. حاولوا غدًا.";
    if (/more than a week ago/i.test(m)) return "لا يمكن مراسلة مسجّلي لقاء مضى عليه أكثر من أسبوع.";
    if (/code of a meetup cannot change/i.test(m)) return "رابط التسجيل للّقاء ثابت ولا يتغيّر.";
    if (/23514|check constraint/i.test(m)) return "أحد الحقول غير صالح (مثلًا الساعة بصيغة 18:00، ورابط الدفع يبدأ بـ https://).";
    if (/JWT|expired|session/i.test(m)) return "انتهت الجلسة. سجّلوا الدخول من جديد.";
    if (/fetch|network/i.test(m)) return "لا يوجد اتصال. حاولوا مرة أخرى.";
    return "حدث خطأ: " + (error && error.message ? error.message : "غير معروف");
  }
  const community = (u) => S.communities.find((c) => c.name && c.name.ar === u);
  const shortName = (u) => { const c = community(u); return (c && c.short && c.short.ar) || u; };
  const meetupLink = (m) => { const c = community(m.university); return `${SITE}/meetup?m=${m.code || `${m.date}-${slug(c && ((c.short && c.short.en) || (c.name && c.name.en)))}`}`; };
  const canEdit = (u) => S.admin || S.unis.includes(u);
  // universities this person may pick (admins: all known ones)
  function allowedUnis() {
    if (!S.admin) return S.unis.slice();
    const set = new Set(S.communities.map((c) => c.name.ar));
    S.defaults.forEach((d) => set.add(d.university));
    S.meetups.forEach((m) => set.add(m.university));
    return [...set];
  }
  // a meetup's code = the end of its registration link: date + university (e.g. 2027-01-14-technion), unique
  function makeCode(row, ownId) {
    const c = community(row.university);
    const base = `${row.date}-${slug(c && ((c.short && c.short.en) || (c.name && c.name.en)))}`;
    let code = base, n = 2;
    while (S.meetups.some((x) => x.code === code && x.id !== ownId)) code = `${base}-${n++}`;
    return code;
  }
  // every row of a query, 1000 at a time (the database answers at most 1000 rows per request)
  async function allRows(make) {
    const out = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await make().range(from, from + 999);
      if (error) return { data: null, error };
      out.push(...(data || []));
      if (!data || data.length < 1000) return { data: out, error: null };
    }
  }
  const defaultsOf = (u) => S.defaults.find((d) => d.university === u) || {};
  const L = (o) => (o && (o.ar || o.en || o.he)) || "";

  // ---------------------------------------------------------------------------
  // sign in: email -> 8-digit code
  // ---------------------------------------------------------------------------
  function drawSignIn(email) {
    document.getElementById("who").innerHTML = "";
    app.innerHTML = `
      <section class="card narrow">
        <h1>الدخول إلى إدارة سند</h1>
        <p class="muted">لمنسّقي سند ومنظّمي اللقاءات. نرسل إلى بريدكم رمزًا من 8 أرقام.</p>
        <form id="fEmail" ${email ? "hidden" : ""}>
          <label for="inEmail">البريد الإلكتروني</label>
          <input id="inEmail" type="email" dir="ltr" autocomplete="email" required>
          <button class="btn" type="submit">أرسلوا لي رمزًا</button>
          <p class="err" aria-live="polite"></p>
        </form>
        <form id="fCode" ${email ? "" : "hidden"}>
          <p>أرسلنا رمزًا إلى <strong dir="ltr">${esc(email)}</strong></p>
          <label for="inCode">الرمز</label>
          <input id="inCode" inputmode="numeric" autocomplete="one-time-code" maxlength="10" dir="ltr" required>
          <button class="btn" type="submit">دخول</button>
          <p class="err" aria-live="polite"></p>
          <p class="small"><button type="button" class="link" id="bResend">إرسال الرمز من جديد</button> · <button type="button" class="link" id="bOther">بريد آخر</button></p>
        </form>
      </section>`;
    const send = async (addr, err) => {
      const { error } = await sb.auth.signInWithOtp({ email: addr, options: { shouldCreateUser: true } });
      if (error) { err.textContent = /rate|seconds/i.test(error.message) ? "انتظروا دقيقة قبل طلب رمز جديد." : errText(error); return false; }
      return true;
    };
    document.getElementById("fEmail").addEventListener("submit", async (e) => {
      e.preventDefault();
      const addr = document.getElementById("inEmail").value.trim().toLowerCase();
      const err = e.target.querySelector(".err");
      if (!isEmail(addr)) { err.textContent = "اكتبوا بريدًا صحيحًا."; return; }
      e.target.querySelector("button").disabled = true;
      if (await send(addr, err)) drawSignIn(addr); else e.target.querySelector("button").disabled = false;
    });
    const fCode = document.getElementById("fCode");
    fCode.addEventListener("submit", async (e) => {
      e.preventDefault();
      const token = document.getElementById("inCode").value.replace(/\D/g, "");
      const err = fCode.querySelector(".err");
      fCode.querySelector("button[type=submit]").disabled = true;
      const { data, error } = await sb.auth.verifyOtp({ email, token, type: "email" });
      if (error) { err.textContent = "الرمز غير صحيح أو انتهت صلاحيته."; fCode.querySelector("button[type=submit]").disabled = false; return; }
      S.user = data.user;
      loadAll();
    });
    document.getElementById("bResend").addEventListener("click", () => send(email, fCode.querySelector(".err")).then((ok) => ok && toast("أرسلنا رمزًا جديدًا.")));
    document.getElementById("bOther").addEventListener("click", () => drawSignIn(""));
    if (email) document.getElementById("inCode").focus();
  }

  function drawWho() {
    document.getElementById("who").innerHTML = S.user
      ? `${S.name ? `<strong>${esc(S.name)}</strong> ` : ""}<span dir="ltr"${S.name ? ' class="muted"' : ""}>${esc(S.user.email)}</span><span class="role">${S.admin ? "مدير/ة" : S.unis.length ? "منظّم/ة: " + esc(S.unis.map(shortName).join("، ")) : S.sanadak ? "فريق سندك" : "منسّق/ة فريق"}</span><button class="link" id="bOut">خروج</button>`
      : "";
    const b = document.getElementById("bOut");
    if (b) b.addEventListener("click", async () => { await sb.auth.signOut(); S.user = null; drawSignIn(""); });
  }

  // ---------------------------------------------------------------------------
  // loading
  // ---------------------------------------------------------------------------
  async function loadAll() {
    app.innerHTML = `<p class="muted">جارٍ التحميل…</p>`;
    const [adm, unis, comm, me, org, sdk, vol, spk] = await Promise.all([
      sb.rpc("is_admin"),
      sb.rpc("my_universities"),
      fetch(SITE + "/data/communities.json", { cache: "no-cache" }).then((r) => r.json()).catch(() => ({ communities: [] })),
      // the name beside the email: their «ملفي» profile, else the name given when they were added as an organiser
      sb.from("profiles").select("name_ar, first_ar, last_ar").eq("id", S.user.id).maybeSingle().then((r) => r, () => ({})),
      sb.from("organisers").select("name").eq("email", (S.user.email || "").toLowerCase()).maybeSingle().then((r) => r, () => ({})),
      // the «سندك» (mentorship) team; the function exists once 2026-12-sanadak.sql was run
      sb.rpc("is_sanadak").then((r) => r, () => ({})),
      // the team coordinators who may open «🙋 المتطوّعون» (2026-12-volunteers-team.sql)
      sb.rpc("is_volunteer_team").then((r) => r, () => ({})),
      // the people an admin added to «🎤 الترشيحات» (2026-12-page-viewers.sql)
      sb.rpc("sees_page", { p: "speakers" }).then((r) => r, () => ({})),
    ]);
    const p = (me && me.data) || {};
    S.name = p.name_ar || [p.first_ar, p.last_ar].filter(Boolean).join(" ") || (org && org.data && org.data.name) || "";
    if (adm.error && unis.error) { app.innerHTML = `<section class="card narrow"><p class="err">${esc(errText(adm.error))}</p></section>`; return; }
    S.admin = !!adm.data;
    S.unis = (unis.data || []).slice();
    S.sanadak = !!(sdk && sdk.data);
    S.volteam = !!(vol && vol.data);
    S.spkview = !!(spk && spk.data);
    S.communities = comm.communities || [];
    drawWho();
    if (!S.admin && !S.unis.length && !S.sanadak && !S.volteam && !S.spkview) {
      app.innerHTML = `<section class="card narrow"><h1>لا توجد صلاحيات بعد</h1>
        <p>دخلتم بالبريد <strong dir="ltr">${esc(S.user && S.user.email)}</strong>، لكنه غير مسجّل كمنظّم/ة لأي جامعة.</p>
        <p class="muted">اطلبوا من فريق سند إضافتكم، ثم ادخلوا من جديد.</p></section>`;
      return;
    }
    await refresh();
  }

  async function refresh() {
    const [m, d, o, r, u] = await Promise.all([
      sb.from("meetups").select("*").order("date"),
      sb.from("meetup_defaults").select("*").order("university"),
      S.admin ? sb.from("organisers").select("*").order("email") : Promise.resolve({ data: [] }),
      // only the counts' ingredients here; names etc. are loaded when a meetup's list is opened
      allRows(() => sb.from("registrations").select("id, meetup_id, attended, paid, amount, attendance, food, institution, level, created_at").order("created_at")),
      // unread website messages, for the «✉️ الرسائل» tab (admins only)
      S.admin ? sb.from("contact_messages").select("id", { count: "exact", head: true }).is("read_at", null).then((x) => x, () => ({})) : Promise.resolve({}),
    ]);
    const bad = m.error || d.error || o.error || r.error;
    if (bad) { app.innerHTML = `<section class="card narrow"><p class="err">${esc(errText(bad))}</p></section>`; return; }
    S.meetups = m.data || [];
    S.defaults = d.data || [];
    S.organisers = o.data || [];
    S.regs = r.data || [];
    S.unread = (u && !u.error && u.count) || 0;
    draw();
  }

  // ---------------------------------------------------------------------------
  // main view: tabs
  // ---------------------------------------------------------------------------
  function draw() {
    // the monthly meetups' tabs sit together under one tab (a second row opens under it), so the bar stays short
    const meet = S.admin || S.unis.length ? [["upcoming", "📅 القادمة"], ["past", "🗂️ السابقة"], ["defaults", "⚙️ إعدادات الجامعات"], ["numbers", "📊 الأرقام"]] : [];
    if (S.admin || S.spkview) meet.push(["speakers", "🎤 ترشيحات المتحدثين"]); // the speaker nomination form (admins and the people listed at its bottom)
    const top = [];
    if (meet.length > 1) top.push({ key: "meetups", label: "📅 اللقاءات الشهرية", items: meet }); else if (meet.length) top.push({ key: meet[0][0], label: meet[0][1] });
    if (S.admin || S.sanadak) top.push({ key: "sanadak", label: "🤝 سندك" }); // (admins see it even before the SQL is run, with a note)
    if (S.admin || S.volteam) top.push({ key: "volunteers", label: "🙋 المتطوّعون", items: [["roster", "👥 الفريق"], ["volunteers", "📝 طلبات التطوّع"]] });
    if (S.admin) top.push({ key: "messages", label: "✉️ الرسائل" + (S.unread ? ` (${S.unread})` : "") }, { key: "members", label: "👤 الأعضاء" }, { key: "oldform", label: "🗂️ الفورم القديم" }, { key: "organisers", label: "🔑 المنظّمون" });
    const keys = top.flatMap((t) => (t.items ? t.items.map(([k]) => k) : [t.key]));
    if (!keys.includes(S.tab)) S.tab = keys[0]; // (an address with a tab this person can't open)
    const group = top.find((t) => t.items && t.items.some(([k]) => k === S.tab));
    const unis = allowedUnis();
    app.innerHTML = `
      <nav class="tabs" role="tablist">${top.map((t) => { const on = t.items ? t === group : S.tab === t.key; return `<button role="tab" class="tab${on ? " on" : ""}" data-tab="${t.items ? t.items[0][0] : t.key}" aria-selected="${on}">${t.label}</button>`; }).join("")}</nav>
      ${group ? `<nav class="tabs subtabs" role="tablist">${group.items.map(([k, l]) => `<button role="tab" class="tab${S.tab === k ? " on" : ""}" data-tab="${k}" aria-selected="${S.tab === k}">${l}</button>`).join("")}</nav>` : ""}
      ${["upcoming", "past", "defaults", "numbers"].includes(S.tab) ? `
        <div class="bar">
          ${S.tab === "upcoming" ? `<button class="btn" id="bNew">+ لقاء جديد</button>` : "<span></span>"}
          ${unis.length > 1 ? `<select id="uniFilter" aria-label="تصفية حسب الجامعة"><option value="">كل الجامعات</option>${unis.map((u) => `<option value="${esc(u)}"${S.uniFilter === u ? " selected" : ""}>${esc(shortName(u))}</option>`).join("")}</select>` : ""}
        </div>
        <div id="list"></div>` : `<div id="list"></div>`}`;
    // the open tab is kept in the address (admin/#members), so a refresh or a shared link opens it again
    app.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => { S.tab = b.dataset.tab; history.replaceState(null, "", "#" + S.tab); draw(); }));
    const nb = document.getElementById("bNew");
    if (nb) nb.addEventListener("click", () => drawMeetupForm(null));
    const uf = document.getElementById("uniFilter");
    if (uf) uf.addEventListener("change", () => { S.uniFilter = uf.value; drawList(); }); // (kept between tabs)
    drawList();
  }

  function drawList() {
    const box = document.getElementById("list");
    if (S.tab === "defaults") return drawDefaults(box);
    if (S.tab === "numbers") return drawNumbers(box);
    if (S.tab === "members") return drawMembers(box);
    if (S.tab === "oldform") return drawOldForm(box);
    if (S.tab === "sanadak") return drawSanadak(box);
    if (S.tab === "volunteers") return drawVolunteers(box);
    if (S.tab === "roster") return drawRoster(box);
    if (S.tab === "speakers") return drawSpeakers(box);
    if (S.tab === "messages") return drawMessages(box);
    if (S.tab === "organisers") return drawOrganisers(box);
    const past = S.tab === "past", t = today();
    const list = S.meetups
      .filter((m) => (past ? m.date < t : m.date >= t))
      .filter((m) => !S.uniFilter || m.university === S.uniFilter || (m.partners || []).includes(S.uniFilter))
      .sort((a, b) => (past ? -1 : 1) * (a.date + (a.start_time || "")).localeCompare(b.date + (b.start_time || "")));
    if (!list.length) { box.innerHTML = `<p class="muted empty">${past ? "لا توجد لقاءات سابقة." : "لا توجد لقاءات قادمة. أضيفوا لقاءً جديدًا."}</p>`; return; }
    box.innerHTML = list.map((m) => meetupCard(m, past)).join("");
    box.querySelectorAll("[data-act]").forEach((b) => b.addEventListener("click", () => {
      const m = S.meetups.find((x) => x.id === b.dataset.id);
      if (!m) return;
      if (b.dataset.act === "edit") drawMeetupForm(m);
      if (b.dataset.act === "copy") drawMeetupForm(m, true);
      if (b.dataset.act === "del") deleteMeetup(m);
      if (b.dataset.act === "hide") toggleHidden(m, b);
      if (b.dataset.act === "people") drawPeople(m);
      if (b.dataset.act === "share") {
        // the meetup's share page (m/<code>): its preview shows the poster; written by the automatic publishing
        const link = `${SITE}/m/${m.code}`;
        navigator.clipboard.writeText(link).then(() => toast("نُسخ رابط المشاركة: " + link), () => prompt("رابط المشاركة:", link));
      }
    }));
  }

  function meetupCard(m, past) {
    const d = defaultsOf(m.university);
    const mode = m.mode !== "default" ? m.mode : d.mode || "in-person";
    const fm = m.food_mode !== "default" ? m.food_mode : d.food_mode || ((m.food || []).length ? "choices" : "none");
    const food = (m.food && m.food.length ? m.food : d.food) || [];
    const chips = [
      m.hidden ? "🙈 مخفي عن الموقع" : "",
      MODES[mode],
      fm === "none" ? "بدون طعام" : food.map((x) => L(x) + (x.price ? ` (${money(x.price)})` : "")).join("، ") || FOOD_MODES[fm],
      m.price || d.price ? "رسوم " + money(m.price || d.price) : "",
      m.entry_permit || d.entry_permit ? "إذن دخول" : "",
      m.poll && m.poll.options && m.poll.options.length ? "تصويت" : "",
      !past && m.open === false ? "التسجيل مغلق" : "",
      (m.partners || []).length ? "مشترك مع " + ((n) => (n.length > 1 ? n.slice(0, -1).join("، ") + " و" + n[n.length - 1] : n[0]))(m.partners.map(shortName)) : "",
      !past && m.deadline ? "حتى " + dateAr(m.deadline, { day: "numeric", month: "long" }) + (m.deadline_time ? "، " + m.deadline_time : "") : "",
    ].filter(Boolean);
    const time = [m.start_time || d.start_time, m.end_time || d.end_time].filter(Boolean).join("–");
    return `<article class="card meetup${past ? " past" : ""}${m.hidden ? " is-hidden" : ""}">
      <div class="m-date"><strong>${esc(dateAr(m.date, { day: "numeric" }))}</strong><span>${esc(dateAr(m.date, { month: "short" }))}</span></div>
      <div class="m-body">
        <h3>${esc(L(m.title) || "لقاء سند المحلي – " + shortName(m.university))}</h3>
        <p class="muted">${esc([shortName(m.university), dateAr(m.date, { weekday: "long" }), time].filter(Boolean).join(" · "))}</p>
        <p class="chips">${chips.map((c) => `<span>${esc(c)}</span>`).join("")}</p>
      </div>
      <div class="m-acts">
        <button class="btn small" data-act="people" data-id="${esc(m.id)}">المسجّلون (${S.regs.filter((r) => r.meetup_id === m.id).length})</button>
        ${canEdit(m.university) ? `<button class="btn small ghost" data-act="edit" data-id="${esc(m.id)}">تعديل</button>` : ""}
        ${canEdit(m.university) ? `<button class="btn small ghost" data-act="copy" data-id="${esc(m.id)}">نسخ</button>` : ""}
        ${canEdit(m.university) && "hidden" in m ? `<button class="btn small ghost" data-act="hide" data-id="${esc(m.id)}" title="${m.hidden ? "يعود اللقاء إلى الموقع فورًا" : "يختفي اللقاء من الموقع فورًا، ويبقى هنا مع المسجّلين"}">${m.hidden ? "👁️ إظهار" : "🙈 إخفاء"}</button>` : ""}
        ${past ? "" : m.hidden ? `<a class="btn small ghost" href="${esc(meetupLink(m))}&preview=1" target="_blank" rel="noopener" title="يراها المنظّمون فقط، ولا يُرسَل منها أي تسجيل">معاينة صفحة التسجيل ↗</a>` : `<a class="btn small ghost" href="${esc(meetupLink(m))}" target="_blank" rel="noopener">صفحة التسجيل ↗</a>`}
        ${past || m.hidden || !m.code ? "" : `<button class="btn small ghost" data-act="share" data-id="${esc(m.id)}" title="رابط يظهر معه البوستر عند مشاركته">🔗 رابط للمشاركة</button>`}
        ${canEdit(m.university) ? `<button class="btn small danger" data-act="del" data-id="${esc(m.id)}">حذف</button>` : ""}
      </div>
    </article>`;
  }

  // ---------------------------------------------------------------------------
  // posters (public files in the "posters" storage bucket, one folder per meetup)
  // ---------------------------------------------------------------------------
  const posterPath = (url) => { const x = String(url || "").match(/\/object\/public\/posters\/(.+)$/); return x ? x[1] : ""; };

  // shrink a picture to at most `max` px wide, as JPEG under 900 KB (the bucket takes up to 1 MB)
  function shrinkImage(file, max) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / img.width), c = document.createElement("canvas");
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        const g = c.getContext("2d");
        g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); // (a transparent PNG gets a white background)
        g.drawImage(img, 0, 0, c.width, c.height);
        const at = (q) => c.toBlob((b) => (!b ? reject(new Error("image")) : b.size > 900 * 1024 && q > 0.5 ? at(q - 0.1) : resolve(b)), "image/jpeg", q);
        at(0.85);
      };
      img.onerror = () => reject(new Error("image"));
      // (read as a data: address: the page's security rules allow those for images, not blob:)
      const r = new FileReader();
      r.onload = () => { img.src = r.result; };
      r.onerror = () => reject(new Error("image"));
      r.readAsDataURL(file);
    });
  }

  // after the meetup is saved: upload a new poster (and drop the old file), or remove it; returns an error text or ""
  async function savePoster(meetup, oldUrl, poster) {
    if (!poster.file && !poster.remove) return "";
    let url = null;
    if (poster.file) {
      const path = `${meetup.id}/${Date.now()}.jpg`;
      const up = await sb.storage.from("posters").upload(path, poster.file, { contentType: "image/jpeg", cacheControl: "31536000" });
      if (up.error) return errText(up.error);
      url = sb.storage.from("posters").getPublicUrl(path).data.publicUrl;
    }
    const { error } = await sb.from("meetups").update({ poster_url: url }).eq("id", meetup.id);
    if (error) return errText(error);
    if (posterPath(oldUrl)) await sb.storage.from("posters").remove([posterPath(oldUrl)]).catch(() => {});
    return "";
  }

  // «إخفاء / إظهار»: the meetup leaves the website (or returns) at once; nothing is deleted
  async function toggleHidden(m, btn) {
    const n = S.regs.filter((r) => r.meetup_id === m.id).length;
    if (!m.hidden && n && !confirm(`إخفاء «${L(m.title) || "لقاء " + shortName(m.university)}» من الموقع؟\nيبقى اللقاء هنا مع ${n} من المسجّلين، ولا يصلهم إشعار بالإخفاء ولا رسالة التذكير ما دام مخفيًا.`)) return;
    btn.disabled = true;
    const { data, error } = await sb.from("meetups").update({ hidden: !m.hidden }).eq("id", m.id).select("hidden").single();
    btn.disabled = false;
    if (error) return toast(errText(error), true);
    toast(data.hidden ? "أُخفي اللقاء من الموقع." : "عاد اللقاء إلى الموقع.");
    refresh();
  }

  async function deleteMeetup(m) {
    const n = S.regs.filter((r) => r.meetup_id === m.id).length;
    if (!confirm(`حذف «${L(m.title) || "لقاء " + shortName(m.university)}» بتاريخ ${dateAr(m.date)}؟${n ? `\nسيُحذف معه ${n} تسجيلًا (الأسماء والهواتف).` : ""}\nلا يمكن التراجع.`)) return;
    const { error } = await sb.from("meetups").delete().eq("id", m.id);
    if (error) return toast(errText(error), true);
    if (posterPath(m.poster_url)) await sb.storage.from("posters").remove([posterPath(m.poster_url)]).catch(() => {});
    toast("حُذف اللقاء.");
    refresh();
  }

  // ---------------------------------------------------------------------------
  // form building blocks
  // ---------------------------------------------------------------------------
  // a text in Arabic, with optional English / Hebrew boxes shown by the "translations" switch
  function langField(key, label, val, { area = false, hint = "", ph = "" } = {}) {
    const v = val || {};
    const box = (l) => {
      const dir = l === "en" ? "ltr" : "rtl";
      const attrs = `data-k="${key}.${l}" dir="${dir}" ${l === "ar" ? `placeholder="${esc(ph)}"` : ""} aria-label="${esc(label)} (${l})"`;
      return area ? `<textarea ${attrs} rows="3">${esc(v[l])}</textarea>` : `<input ${attrs} value="${esc(v[l])}">`;
    };
    return `<div class="f"><label>${label}</label>${hint ? `<p class="hint">${hint}</p>` : ""}${box("ar")}
      <div class="tr"><span>English</span>${box("en")}<span>עברית</span>${box("he")}</div></div>`;
  }
  const readLangs = (form, key) => {
    const o = {};
    ["ar", "en", "he"].forEach((l) => { const el = form.querySelector(`[data-k="${key}.${l}"]`); const v = el ? el.value.trim() : ""; if (v) o[l] = v; });
    return Object.keys(o).length ? o : null;
  };
  // repeatable rows (meals, poll options)
  function rowsField(key, rows, withPrice) {
    const row = (r = {}) => `<div class="row">
        <input data-f="ar" value="${esc(r.ar)}" placeholder="${withPrice ? "اسم الوجبة، مثلًا: بيتزا دومينوز" : "خيار"}" aria-label="الاسم">
        ${withPrice ? `<input data-f="price" class="price" value="${esc(r.price)}" inputmode="decimal" placeholder="السعر" aria-label="السعر ₪">` : ""}
        <button type="button" class="link danger" data-rm aria-label="حذف">✕</button>
        <div class="tr"><input data-f="en" dir="ltr" value="${esc(r.en)}" placeholder="English"><input data-f="he" value="${esc(r.he)}" placeholder="עברית"></div>
      </div>`;
    return `<div class="rows" data-rows="${key}">${(rows && rows.length ? rows : [{}]).map(row).join("")}</div>
      <button type="button" class="link" data-add="${key}">+ إضافة ${withPrice ? "وجبة" : "خيار"}</button>
      <template data-tpl="${key}">${row()}</template>`;
  }
  const readRows = (form, key, withPrice) => [...form.querySelectorAll(`[data-rows="${key}"] .row`)].map((r) => {
    const o = {};
    ["ar", "en", "he"].concat(withPrice ? ["price"] : []).forEach((f) => { const v = r.querySelector(`[data-f="${f}"]`).value.trim(); if (v) o[f] = f === "price" ? v.replace(/[^\d.]/g, "") || v : v; });
    return o;
  }).filter((o) => o.ar || o.en || o.he);
  function wireRows(form) {
    form.addEventListener("click", (e) => {
      const add = e.target.closest("[data-add]");
      if (add) { const k = add.dataset.add; form.querySelector(`[data-rows="${k}"]`).insertAdjacentHTML("beforeend", form.querySelector(`[data-tpl="${k}"]`).innerHTML); }
      const rm = e.target.closest("[data-rm]");
      if (rm) { const rows = rm.closest(".rows"); rm.closest(".row").remove(); if (!rows.children.length) rows.insertAdjacentHTML("beforeend", form.querySelector(`[data-tpl="${rows.dataset.rows}"]`).innerHTML); }
    });
  }
  const radios = (name, options, value) => `<div class="radios">${Object.entries(options).map(([v, l]) =>
    `<label class="radio"><input type="radio" name="${name}" value="${v}"${value === v ? " checked" : ""}><span>${esc(l)}</span></label>`).join("")}</div>`;
  const hasTr = (...objs) => objs.some((o) => o && (o.en || o.he || (Array.isArray(o) && o.some((x) => x && (x.en || x.he)))));
  const trSwitch = (on) => `<label class="switch"><input type="checkbox" class="trOn"${on ? " checked" : ""}> إظهار حقول الترجمة (English / עברית). اختيارية: بدونها يظهر العربي.</label>`;
  function wireTr(form) {
    const sw = form.querySelector(".trOn");
    const set = () => form.classList.toggle("show-tr", sw.checked);
    sw.addEventListener("change", set); set();
  }

  // ---------------------------------------------------------------------------
  // meetup form (new / edit / copy)
  // ---------------------------------------------------------------------------
  async function drawMeetupForm(m, copy) {
    // the private links live in their own table (organisers and admins only); load them first
    let priv0 = null, hadPrivate = false;
    if (m && !copy) {
      const { data, error } = await sb.from("meetup_private").select("zoom_link, whatsapp_group").eq("meetup_id", m.id).maybeSingle();
      if (error) return toast(errText(error), true);
      priv0 = data; hadPrivate = !!data;
    }
    const unis = allowedUnis();
    const isNew = !m || copy;
    const v = m ? { ...m } : { university: S.uniFilter || (unis.length === 1 ? unis[0] : ""), mode: "default", food_mode: "default", food: [], open: true };
    if (copy) { v.date = ""; v.deadline = null; v.deadline_time = null; v.id = null; v.poster_url = null; }
    const uniOptions = unis.includes(v.university) || !v.university ? unis : unis.concat([v.university]);
    app.innerHTML = `
      <p><button class="link" id="bBack">→ رجوع للقائمة</button></p>
      <form class="card form" id="fMeetup" novalidate>
        <h1>${copy ? "نسخ لقاء" : isNew ? "لقاء جديد" : "تعديل لقاء"}</h1>
        <p class="hint">يكفي غالبًا الجامعة والتاريخ والموضوع: الحقول الفارغة تُؤخذ من «إعدادات الجامعات».</p>
        ${trSwitch(hasTr(v.title, v.description, v.place, v.food_note, v.food))}

        <h2>📍 الأساسيات</h2>
        <div class="grid">
          <div class="f"><label for="inUni">الجامعة</label>
            <select id="inUni" required>${uniOptions.length > 1 || !uniOptions.length ? `<option value="">اختاروا…</option>` : ""}${uniOptions.map((u) => `<option value="${esc(u)}"${u === v.university ? " selected" : ""}>${esc(u)}</option>`).join("")}${S.admin ? `<option value="__other">مكان آخر…</option>` : ""}</select>
            <input id="inUniOther" placeholder="اسم المكان" hidden></div>
          <div class="f"><label for="inDate">التاريخ</label><input id="inDate" type="date" value="${esc(v.date || "")}" required></div>
          <div class="f"><label for="inStart">ساعة البدء</label><input id="inStart" type="time" value="${esc(v.start_time || "")}"><p class="hint" data-def="start_time"></p></div>
          <div class="f"><label for="inEnd">ساعة الانتهاء</label><input id="inEnd" type="time" value="${esc(v.end_time || "")}"><p class="hint" data-def="end_time"></p></div>
        </div>
        <div class="f"><label>🤝 جامعات شريكة (اختياري)</label>
          <div class="partner-checks">${S.communities.map((c) => c.name.ar).map((u) => `<label class="check"><input type="checkbox" data-partner value="${esc(u)}"${(v.partners || []).includes(u) ? " checked" : ""}> ${esc(shortName(u))}</label>`).join("")}</div>
          <p class="hint">لقاء مشترك: يبقى لقاء الجامعة المختارة أعلاه (رابط التسجيل والمتطوّعون)، ويظهر أيضًا تحت الجامعات الشريكة في تقويم الموقع.</p></div>

        <h2>📝 المضمون</h2>
        ${langField("title", "موضوع اللقاء (اختياري)", v.title, { ph: "مثلًا: كيف نمسك بالجسيم الشبح؟", hint: "إن تُرك فارغًا: «لقاء سند المحلي – اسم الجامعة»" })}
        ${langField("description", "وصف (اختياري)", v.description, { area: true, ph: "مثلًا: ملخّص المحاضرة" })}
        <div class="f poster-field"><label for="inPoster">🖼️ صورة البوستر (اختياري)</label>
          <div class="poster-pick">
            <img id="posterImg" alt="البوستر"${v.poster_url ? ` src="${esc(v.poster_url)}"` : " hidden"}>
            <div><input id="inPoster" type="file" accept="image/jpeg,image/png,image/webp">
              <button type="button" class="btn small ghost" id="bPosterDel"${v.poster_url ? "" : " hidden"}>إزالة الصورة</button></div>
          </div>
          <p class="hint">تظهر في صفحة اللقاء، وكصورة الرابط عند مشاركته (واتساب وغيره). تُصغَّر تلقائيًا قبل الرفع.</p></div>

        <h2>💻 الحضور والمكان</h2>
        <div class="f"><label>حضوري أو Zoom</label>${radios("mode", MODES, v.mode || "default")}<p class="hint" data-def="mode"></p></div>
        ${langField("place", "المكان (اختياري)", v.place, { ph: "مثلًا: مبنى تاوب، قاعة 2، أو «القاعة تُحدَّد لاحقًا»" })}
        <p class="hint" data-def="place"></p>
        <label class="check"><input type="checkbox" id="inPermit"${v.entry_permit ? " checked" : ""}> يحتاج الضيوف إذن دخول</label>
        <p class="hint" data-def="entry_permit"></p>
        <div class="grid private">
          <div class="f"><label for="inZoom">🔒 رابط Zoom</label><input id="inZoom" type="url" dir="ltr" placeholder="https://"><p class="hint">يصل بالبريد فقط لمن يختار Zoom. لا يظهر في الموقع. إن تُرك فارغًا: رابط Zoom الخاص بالجامعة (إعدادات الجامعات).</p></div>
          <div class="f"><label for="inGroup">🔒 رابط مجموعة واتساب للّقاء</label><input id="inGroup" type="url" dir="ltr" placeholder="https://chat.whatsapp.com/…"><p class="hint">يصل بالبريد لمن يحضر من مؤسسة أخرى (تعليمات الدخول والوصول). لا يظهر في الموقع.</p></div>
        </div>

        <h2>🍽️ الطعام</h2>
        <div class="f"><label>نوع سؤال الطعام</label>${radios("food_mode", FOOD_MODES, v.food_mode || "default")}<p class="hint" data-def="food"></p></div>
        <div class="f" id="mealsBox"><label>الوجبات وأسعارها (₪)</label><p class="hint">وجبة واحدة: اكتبوا وجبة واحدة. عدّة خيارات: سطر لكل خيار. «بدون طعام» يُضاف تلقائيًا.</p>${rowsField("food", v.food, true)}</div>
        ${langField("food_note", "ملاحظة عن الطعام (اختياري)", v.food_note, { ph: "مثلًا: العشاء في يوم اللقاء" })}

        <h2>💳 الدفع</h2>
        <div class="grid">
          <div class="f"><label for="inPrice">رسوم الدخول (اختياري)</label><input id="inPrice" inputmode="decimal" value="${esc(v.price || "")}" placeholder="مثلًا: 20"><p class="hint" data-def="price"></p></div>
          <div class="f"><label for="inPay">رابط الدفع (Bit / PayBox)</label><input id="inPay" type="url" dir="ltr" value="${esc(v.payment_link || "")}" placeholder="https://"><p class="hint" data-def="payment_link"></p></div>
        </div>
        <p class="hint">زر الدفع يصل فقط لمن عليه مبلغ: رسوم الدخول و/أو وجبة لها سعر.</p>

        <h2>🗳️ تصويت (اختياري)</h2>
        ${langField("pollq", "السؤال", v.poll && v.poll.question, { ph: "مثلًا: ماذا نأكل في اللقاء القادم؟" })}
        <div class="f"><label>الخيارات</label>${rowsField("poll", v.poll && v.poll.options, false)}</div>

        <h2>⏳ التسجيل</h2>
        <div class="grid">
          <div class="f"><label for="inDeadline">آخر موعد للتسجيل (اختياري)</label><input id="inDeadline" type="date" value="${esc(v.deadline || "")}"></div>
          <div class="f"><label for="inDeadlineTime">ساعة إغلاق التسجيل</label><input id="inDeadlineTime" type="time" value="${esc(v.deadline_time || "")}" dir="ltr">
            <p class="hint">إن تُركت فارغة: 23:59 من ذلك اليوم.</p></div>
          <div class="f"><label>&nbsp;</label><label class="check"><input type="checkbox" id="inOpen"${v.open !== false ? " checked" : ""}> التسجيل مفتوح</label></div>
        </div>

        <div class="actions">
          <button class="btn" type="submit">حفظ</button>
          <button class="btn ghost" type="button" id="bCancel">إلغاء</button>
          <p class="err" aria-live="polite"></p>
        </div>
      </form>`;
    const form = document.getElementById("fMeetup");
    if (priv0) { document.getElementById("inZoom").value = priv0.zoom_link || ""; document.getElementById("inGroup").value = priv0.whatsapp_group || ""; }
    wireTr(form);
    wireRows(form);
    const back = () => { draw(); window.scrollTo(0, 0); };
    document.getElementById("bBack").addEventListener("click", back);
    document.getElementById("bCancel").addEventListener("click", back);
    const uniSel = document.getElementById("inUni"), uniOther = document.getElementById("inUniOther");
    const uni = () => (uniSel.value === "__other" ? uniOther.value.trim() : uniSel.value);
    const mealsBox = document.getElementById("mealsBox");
    const sync = () => {
      uniOther.hidden = uniSel.value !== "__other";
      const fm = (form.querySelector("[name=food_mode]:checked") || {}).value;
      mealsBox.hidden = !(fm === "single" || fm === "choices");
      showDefaults(form, defaultsOf(uni()));
    };
    form.addEventListener("change", sync);
    form.addEventListener("input", (e) => { if (e.target === uniOther) sync(); });
    sync();

    // the poster: chosen here, shrunk in the browser, uploaded when the meetup is saved
    const poster = { file: null, remove: false };
    const pImg = document.getElementById("posterImg"), pIn = document.getElementById("inPoster"), pDel = document.getElementById("bPosterDel");
    pIn.addEventListener("change", async () => {
      const f = pIn.files[0];
      if (!f) return;
      try {
        poster.file = await shrinkImage(f, 1080);
        poster.remove = false;
        pImg.src = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(poster.file); });
        pImg.hidden = false; pDel.hidden = false;
      } catch (err) { poster.file = null; pIn.value = ""; toast("تعذّرت قراءة الصورة. جرّبوا ملف JPG أو PNG.", true); }
    });
    pDel.addEventListener("click", () => { poster.file = null; poster.remove = true; pIn.value = ""; pImg.hidden = true; pImg.removeAttribute("src"); pDel.hidden = true; });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const err = form.querySelector(".actions .err");
      err.textContent = "";
      const fm = form.querySelector("[name=food_mode]:checked").value;
      const pollOptions = readRows(form, "poll", false);
      const row = {
        university: uni(),
        date: document.getElementById("inDate").value,
        start_time: document.getElementById("inStart").value || null,
        end_time: document.getElementById("inEnd").value || null,
        title: readLangs(form, "title"),
        description: readLangs(form, "description"),
        mode: form.querySelector("[name=mode]:checked").value,
        place: readLangs(form, "place"),
        entry_permit: document.getElementById("inPermit").checked,
        food_mode: fm,
        food: fm === "single" || fm === "choices" ? readRows(form, "food", true).slice(0, fm === "single" ? 1 : 12) : [],
        food_note: readLangs(form, "food_note"),
        price: document.getElementById("inPrice").value.trim().replace(/\s*₪$/, "") || null,
        payment_link: document.getElementById("inPay").value.trim() || null,
        poll: pollOptions.length ? { question: readLangs(form, "pollq") || { ar: "تصويت" }, options: pollOptions } : null,
        partners: [...form.querySelectorAll("[data-partner]:checked")].map((x) => x.value),
        deadline: document.getElementById("inDeadline").value || null,
        deadline_time: (document.getElementById("inDeadline").value && document.getElementById("inDeadlineTime").value) || null,
        open: document.getElementById("inOpen").checked,
      };
      // friendly checks (the database checks again)
      if (!row.university) return (err.textContent = "اختاروا الجامعة.");
      row.partners = row.partners.filter((u) => u !== row.university); // (the host isn't its own partner)
      if (!canEdit(row.university)) return (err.textContent = "ليس لديك صلاحية لهذه الجامعة.");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date)) return (err.textContent = "اختاروا التاريخ.");
      if (row.payment_link && !/^https:\/\/[^\s<>"]+$/.test(row.payment_link)) return (err.textContent = "رابط الدفع يجب أن يبدأ بـ https://");
      const priv = { zoom_link: document.getElementById("inZoom").value.trim() || null, whatsapp_group: document.getElementById("inGroup").value.trim() || null };
      if ([priv.zoom_link, priv.whatsapp_group].some((u) => u && !/^https:\/\/[^\s<>"']+$/.test(u))) return (err.textContent = "روابط Zoom والواتساب يجب أن تبدأ بـ https://");
      // the registration link's code: kept once given (an old shared link keeps working), unique
      row.code = (!isNew && m.code) || makeCode(row, isNew ? null : m.id);
      if ((fm === "single" || fm === "choices") && !row.food.length) return (err.textContent = "اكتبوا وجبة واحدة على الأقل، أو اختاروا «بدون طعام».");
      if (row.deadline && row.deadline > row.date) return (err.textContent = "آخر موعد للتسجيل بعد تاريخ اللقاء.");
      const clash = S.meetups.find((x) => x.university === row.university && x.date === row.date && x.id !== (isNew ? null : m.id));
      if (clash) return (err.textContent = "يوجد لقاء آخر لنفس الجامعة في نفس التاريخ.");
      form.querySelector("button[type=submit]").disabled = true;
      delete row.poster_url; // set below, after the upload
      const res = isNew
        ? await sb.from("meetups").insert(row).select().single()
        : await sb.from("meetups").update(row).eq("id", m.id).select().single();
      form.querySelector("button[type=submit]").disabled = false;
      if (res.error) return (err.textContent = errText(res.error));
      if (priv.zoom_link || priv.whatsapp_group || hadPrivate) {
        const pr = await sb.from("meetup_private").upsert({ meetup_id: res.data.id, ...priv }, { onConflict: "meetup_id" });
        if (pr.error) toast("حُفظ اللقاء، لكن لم تُحفظ الروابط الخاصة: " + errText(pr.error), true);
      }
      const posterErr = await savePoster(res.data, isNew ? null : m.poster_url, poster);
      if (posterErr) toast("حُفظ اللقاء، لكن لم تُحفظ صورة البوستر: " + posterErr, true);
      else toast(res.data.hidden ? "حُفظ. اللقاء مخفي عن الموقع." : "حُفظ، وظهر في الموقع.");
      S.tab = res.data.date < today() ? "past" : "upcoming";
      history.replaceState(null, "", "#" + S.tab);
      await refresh();
      window.scrollTo(0, 0);
    });
  }

  // under each field: what the university's defaults would give when it's left empty
  function showDefaults(form, d) {
    const say = (k, text) => { const el = form.querySelector(`[data-def="${k}"]`); if (el) el.textContent = text ? "فارغ = من إعدادات الجامعة: " + text : ""; };
    say("start_time", d.start_time);
    say("end_time", d.end_time);
    say("mode", d.mode ? MODES[d.mode] : "حضوري");
    say("place", L(d.place));
    say("entry_permit", d.entry_permit ? "يحتاج إذن دخول" : "");
    say("food", d.food_mode ? FOOD_MODES[d.food_mode] + ((d.food || []).length ? ": " + d.food.map((x) => L(x) + (x.price ? ` (${money(x.price)})` : "")).join("، ") : "") : "بدون طعام");
    say("price", money(d.price));
    say("payment_link", d.payment_link);
  }

  // ---------------------------------------------------------------------------
  // each university's defaults
  // ---------------------------------------------------------------------------
  function drawDefaults(box) {
    const unis = allowedUnis().filter((u) => !S.uniFilter || u === S.uniFilter);
    box.innerHTML = `<p class="hint intro">لكل جامعة القيم المعتادة للقاءاتها. كل لقاء يأخذها لأي حقل يُترك فارغًا فيه، وما يُكتب في اللقاء نفسه يتقدّم عليها.</p>
      ${unis.map((u) => defaultsCard(u)).join("")}
      ${S.admin ? `<form class="card add" id="fAddUni"><label for="inNewUni">إضافة إعدادات لمكان آخر</label><div class="inline"><input id="inNewUni" placeholder="اسم الجامعة أو المكان"><button class="btn small" type="submit">إضافة</button></div></form>` : ""}`;
    sb.from("university_contacts").select("university, contacts, zoom_link").then(({ data }) => (data || []).forEach((c) => {
      const f = [...box.querySelectorAll("form[data-uni]")].find((x) => x.dataset.uni === c.university);
      if (f) { f.querySelector('[data-x="contacts"]').value = c.contacts || ""; f.querySelector('[data-x="zoom_link"]').value = c.zoom_link || ""; }
    }));
    box.querySelectorAll("form[data-uni]").forEach((form) => {
      wireTr(form); wireRows(form);
      const mealsBox = form.querySelector(".mealsBox");
      const sync = () => { const fm = form.querySelector("[name=d_food_mode]:checked").value; mealsBox.hidden = !(fm === "single" || fm === "choices"); };
      form.addEventListener("change", sync); sync();
      form.addEventListener("submit", (e) => saveDefaults(e, form));
    });
    const add = document.getElementById("fAddUni");
    if (add) add.addEventListener("submit", async (e) => {
      e.preventDefault();
      const u = document.getElementById("inNewUni").value.trim();
      if (u.length < 2) return;
      const { error } = await sb.from("meetup_defaults").insert({ university: u });
      if (error) return toast(errText(error), true);
      toast("أُضيف."); refresh();
    });
  }

  function defaultsCard(u) {
    const d = defaultsOf(u);
    const fm = d.food_mode || "none";
    return `<form class="card form defaults" data-uni="${esc(u)}" novalidate>
      <h2>${esc(u)}</h2>
      ${trSwitch(hasTr(d.place, d.food_note, d.food))}
      <div class="grid">
        <div class="f"><label>ساعة البدء المعتادة</label><input data-x="start_time" type="time" value="${esc(d.start_time || "")}"></div>
        <div class="f"><label>ساعة الانتهاء المعتادة</label><input data-x="end_time" type="time" value="${esc(d.end_time || "")}"></div>
      </div>
      <div class="f"><label>حضوري أو Zoom</label>${radios("d_mode", { "in-person": MODES["in-person"], online: MODES.online, hybrid: MODES.hybrid }, d.mode || "in-person")}</div>
      ${langField("place", "المكان المعتاد (اختياري)", d.place)}
      <label class="check"><input type="checkbox" data-x="entry_permit"${d.entry_permit ? " checked" : ""}> يحتاج الضيوف إذن دخول</label>
      <div class="f"><label>نوع سؤال الطعام</label>${radios("d_food_mode", { none: FOOD_MODES.none, single: FOOD_MODES.single, choices: FOOD_MODES.choices }, fm)}</div>
      <div class="f mealsBox"><label>الوجبات وأسعارها (₪)</label>${rowsField("food", d.food, true)}</div>
      ${langField("food_note", "ملاحظة عن الطعام (اختياري)", d.food_note)}
      <div class="grid">
        <div class="f"><label>رسوم الدخول (اختياري)</label><input data-x="price" inputmode="decimal" value="${esc(d.price || "")}" placeholder="مثلًا: 20"></div>
        <div class="f"><label>رابط الدفع (Bit / PayBox)</label><input data-x="payment_link" type="url" dir="ltr" value="${esc(d.payment_link || "")}" placeholder="https://"></div>
      </div>
      <div class="f"><label>🔒 رابط Zoom للّقاءات</label>
        <input data-x="zoom_link" type="url" dir="ltr" placeholder="https://">
        <p class="hint">لكل لقاء لهذه الجامعة لم يُكتب له رابط Zoom خاص. يصل بالبريد فقط لمن يختار Zoom. لا يظهر في الموقع.</p></div>
      <div class="f"><label>🔒 متطوّعو اللقاءات للتواصل</label>
        <textarea data-x="contacts" rows="3" maxlength="1000" placeholder="سطر لكل شخص: الاسم · رقم الهاتف، مثلًا: سارة أحمد · 050-000-0000"></textarea>
        <p class="hint">يصل في بريد التأكيد والتذكير لكل من يسجّل للقاءات هذه الجامعة، الاسم مع زرّ واتساب. لا يظهر في الموقع.</p></div>
      <div class="actions"><button class="btn" type="submit">حفظ إعدادات ${esc(shortName(u))}</button><p class="err" aria-live="polite"></p></div>
    </form>`;
  }

  async function saveDefaults(e, form) {
    e.preventDefault();
    const err = form.querySelector(".actions .err");
    err.textContent = "";
    const x = (k) => form.querySelector(`[data-x="${k}"]`);
    const fm = form.querySelector("[name=d_food_mode]:checked").value;
    const row = {
      university: form.dataset.uni,
      start_time: x("start_time").value || null,
      end_time: x("end_time").value || null,
      mode: form.querySelector("[name=d_mode]:checked").value,
      place: readLangs(form, "place"),
      entry_permit: x("entry_permit").checked,
      food_mode: fm,
      food: fm === "none" ? [] : readRows(form, "food", true).slice(0, fm === "single" ? 1 : 12),
      food_note: readLangs(form, "food_note"),
      price: x("price").value.trim().replace(/\s*₪$/, "") || null,
      payment_link: x("payment_link").value.trim() || null,
    };
    if (row.payment_link && !/^https:\/\/[^\s<>"]+$/.test(row.payment_link)) return (err.textContent = "رابط الدفع يجب أن يبدأ بـ https://");
    if (fm !== "none" && !row.food.length) return (err.textContent = "اكتبوا وجبة واحدة على الأقل، أو اختاروا «بدون طعام».");
    const zoom = x("zoom_link").value.trim() || null;
    if (zoom && !/^https:\/\/[^\s<>"']+$/.test(zoom)) return (err.textContent = "رابط Zoom يجب أن يبدأ بـ https://");
    const btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    const { error } = await sb.from("meetup_defaults").upsert(row, { onConflict: "university" });
    const c = await sb.from("university_contacts").upsert({ university: row.university, contacts: x("contacts").value.trim() || null, zoom_link: zoom }, { onConflict: "university" });
    btn.disabled = false;
    if (error || c.error) return (err.textContent = errText(error || c.error));
    toast("حُفظت إعدادات " + shortName(row.university) + ".");
    const { data } = await sb.from("meetup_defaults").select("*").order("university");
    if (data) S.defaults = data;
  }

  // ---------------------------------------------------------------------------
  // organisers (admins only; the database refuses anyone else anyway)
  // ---------------------------------------------------------------------------
  function drawOrganisers(box) {
    const unis = S.communities.map((c) => c.name.ar);
    const uniChecks = (sel) => unis.map((u) => `<label class="check inline-check"><input type="checkbox" value="${esc(u)}"${(sel || []).includes(u) ? " checked" : ""}> ${esc(shortName(u))}</label>`).join("");
    box.innerHTML = `<p class="hint intro">المنظّم/ة يدخل بهذا البريد، ويرى ويعدّل لقاءات الجامعات المؤشَّرة وإعداداتها فقط. المديرون يُضافون من Supabase فقط.</p>
      ${S.organisers.map((o) => `<form class="card org" data-email="${esc(o.email)}">
        <p>${o.name ? `<strong>${esc(o.name)}</strong> · ` : ""}<span dir="ltr"${o.name ? ' class="muted"' : ""}>${esc(o.email)}</span></p>
        <div class="checks">${uniChecks(o.universities)}</div>
        <div class="actions"><button class="btn small" type="submit">حفظ</button><button class="btn small danger" type="button" data-del>إزالة</button></div>
      </form>`).join("") || `<p class="muted empty">لا يوجد منظّمون بعد.</p>`}
      <form class="card org" id="fNewOrg">
        <h2>إضافة منظّم/ة</h2>
        <div class="grid">
          <div class="f"><label for="inOrgEmail">البريد الإلكتروني</label><input id="inOrgEmail" type="email" dir="ltr" required></div>
          <div class="f"><label for="inOrgName">الاسم (اختياري)</label><input id="inOrgName" maxlength="80"></div>
        </div>
        <div class="checks">${uniChecks([])}</div>
        <div class="actions"><button class="btn" type="submit">إضافة</button><p class="err" aria-live="polite"></p></div>
      </form>`;
    const picked = (form) => [...form.querySelectorAll(".checks input:checked")].map((i) => i.value);
    box.querySelectorAll("form[data-email]").forEach((form) => {
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const { error } = await sb.from("organisers").update({ universities: picked(form) }).eq("email", form.dataset.email);
        if (error) return toast(errText(error), true);
        toast("حُفظ."); refresh();
      });
      form.querySelector("[data-del]").addEventListener("click", async () => {
        if (!confirm("إزالة " + form.dataset.email + " من المنظّمين؟")) return;
        const { error } = await sb.from("organisers").delete().eq("email", form.dataset.email);
        if (error) return toast(errText(error), true);
        toast("أُزيل."); refresh();
      });
    });
    const nf = document.getElementById("fNewOrg");
    nf.addEventListener("submit", async (e) => {
      e.preventDefault();
      const err = nf.querySelector(".err");
      const email = document.getElementById("inOrgEmail").value.trim().toLowerCase();
      if (!isEmail(email)) return (err.textContent = "اكتبوا بريدًا صحيحًا.");
      if (!picked(nf).length) return (err.textContent = "اختاروا جامعة واحدة على الأقل.");
      const { error } = await sb.from("organisers").insert({ email, name: document.getElementById("inOrgName").value.trim() || null, universities: picked(nf) });
      if (error) return (err.textContent = /23505|duplicate/i.test(error.message + error.code) ? "هذا البريد مضاف من قبل." : errText(error));
      toast("أُضيف. يمكنه/ا الدخول الآن بهذا البريد."); refresh();
    });
  }

  // ---------------------------------------------------------------------------
  // shared bits for people lists
  // ---------------------------------------------------------------------------
  // 050-123 4567 -> 972501234567 ; +44 7700 900123 -> 447700900123 (for wa.me links)
  function waNumber(phone) {
    let d = String(phone || "").replace(/[^\d+]/g, "");
    if (d.startsWith("+")) d = d.slice(1);
    else if (d.startsWith("00")) d = d.slice(2);
    else if (d.startsWith("0")) d = "972" + d.slice(1);
    else if (/^5\d{8}$/.test(d)) d = "972" + d;
    d = d.replace(/\D/g, "");
    return d.length >= 9 && d.length <= 15 ? d : "";
  }
  const waLink = (phone) => { const n = waNumber(phone); return n ? `<a class="wa" href="https://wa.me/${n}" target="_blank" rel="noopener" title="واتساب">💬</a>` : ""; };
  const mailLink = (email) => {
    const e = String(email || "").trim();
    if (!isEmail(e) || /[?&#%,;:/\\\s<>"']/.test(e)) return "";
    const at = e.lastIndexOf("@");
    return `<a href="mailto:${esc(encodeURIComponent(e.slice(0, at)) + "@" + e.slice(at + 1))}" title="${esc(e)}">✉️</a>`;
  };
  const dt = (d) => new Date(d).toLocaleDateString("ar-PS-u-nu-latn", { day: "numeric", month: "short", year: "2-digit" });
  const yn = (v) => (v === true ? "نعم" : v === false ? "لا" : "");
  // Excel-friendly CSV (UTF-8 with BOM); cells that start like a formula are made plain text
  function downloadCsv(name, header, rows) {
    const cell = (v) => {
      let t = v == null ? "" : String(v);
      if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
      return '"' + t.replace(/"/g, '""') + '"';
    };
    const csv = "﻿" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = name.replace(/[\\/:*?"<>|]+/g, "-") + ".csv";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  // counts -> horizontal bars
  function bars(title, counts, opts = {}) {
    const entries = Object.entries(counts).filter(([k]) => k && k !== "undefined").sort((a, b) => (opts.keepOrder ? 0 : b[1] - a[1])).slice(0, opts.top || 50);
    const max = Math.max(1, ...entries.map((e) => e[1]));
    return `<section class="card stat"><h3>${esc(title)}</h3>${entries.length ? entries.map(([k, v]) => `
      <div class="bar-row"><span class="bar-k">${esc(k)}</span><span class="bar-track"><span class="bar-fill" data-w="${Math.round((v / max) * 100)}"></span></span><span class="bar-v">${v}</span></div>`).join("") : `<p class="muted">لا توجد بيانات بعد.</p>`}</section>`;
  }
  // bar widths are set from code: the page's security policy doesn't allow inline styles
  const fillBars = (root) => root.querySelectorAll(".bar-fill[data-w]").forEach((b) => { b.style.width = b.dataset.w + "%"; });
  const countBy = (list, f) => list.reduce((o, x) => { const k = f(x); if (k) o[k] = (o[k] || 0) + 1; return o; }, {});
  const kpi = (label, value, sub) => `<div class="kpi"><strong>${esc(value)}</strong><span>${esc(label)}</span>${sub ? `<small>${esc(sub)}</small>` : ""}</div>`;

  // ---------------------------------------------------------------------------
  // one meetup's registrations
  // ---------------------------------------------------------------------------
  async function drawPeople(m) {
    app.innerHTML = `<p class="muted">جارٍ التحميل…</p>`;
    const [r, msgs] = await Promise.all([
      sb.from("registrations").select("*").eq("meetup_id", m.id).order("created_at"),
      sb.from("meetup_messages").select("id, subject, body, status, created_at, sent_at, sent_count").eq("meetup_id", m.id).order("created_at", { ascending: false }),
    ]);
    if (r.error) { app.innerHTML = `<section class="card narrow"><p class="err">${esc(errText(r.error))}</p></section>`; return; }
    const people = r.data || [];
    const editable = canEdit(m.university);
    // a partner university's organisers (a joint meetup): they see the list and mark paid / attended; the host deletes and messages
    const marks = editable || (m.partners || []).some((u) => canEdit(u));
    const title = L(m.title) || "لقاء سند المحلي – " + shortName(m.university);
    const zoom = people.filter((p) => /zoom/i.test(p.attendance || "")).length;
    const permit = people.filter((p) => /إذن/.test(p.attendance || "")).length;
    const owe = people.filter((p) => Number(p.amount) > 0);
    const due = owe.reduce((s, p) => s + Number(p.amount), 0), paid = owe.filter((p) => p.paid).reduce((s, p) => s + Number(p.amount), 0);
    const polls = {};
    people.forEach((p) => String(p.poll || "").split("|").map((x) => x.trim()).filter(Boolean).forEach((x) => { polls[x] = (polls[x] || 0) + 1; }));
    const status = { pending: "بانتظار الإرسال", sending: "قيد الإرسال", sent: "أُرسلت", failed: "فشل الإرسال" };
    app.innerHTML = `
      <p><button class="link" id="bBack">→ رجوع للقائمة</button></p>
      <section class="card">
        <h1>${esc(title)}</h1>
        <p class="muted">${esc([shortName(m.university), dateAr(m.date)].join(" · "))}</p>
        <div class="kpis">
          ${kpi("مسجّلون", people.length)}
          ${zoom ? kpi("عبر Zoom", zoom) : ""}
          ${permit ? kpi("يحتاجون إذن دخول", permit) : ""}
          ${kpi("حضروا", people.filter((p) => p.attended).length)}
          ${owe.length ? kpi("دفعوا", `${owe.filter((p) => p.paid).length} من ${owe.length}`, `${paid} من ${due} ₪`) : ""}
        </div>
      </section>
      <div class="stats-2">${bars("الطعام", countBy(people, (p) => p.food))}${Object.keys(polls).length ? bars("التصويت", polls) : ""}</div>
      <section class="card">
        <div class="bar"><input id="pSearch" placeholder="بحث بالاسم أو المؤسسة…" aria-label="بحث"><button class="btn small ghost" id="bCsv">تنزيل Excel</button></div>
        <div class="table-wrap"><table class="people">
          <thead><tr><th>#</th><th>الاسم</th><th>المؤسسة</th><th>الحضور</th><th>الطعام</th><th>المبلغ</th><th>دفع</th><th>حضر</th><th>تواصل</th><th>ملاحظات</th>${editable ? "<th></th>" : ""}</tr></thead>
          <tbody>${people.map((p, i) => `<tr data-id="${esc(p.id)}" data-q="${esc((p.name + " " + (p.institution || "")).toLowerCase())}">
            <td>${i + 1}</td>
            <td><strong>${esc(p.name)}</strong><br><small class="muted">${esc([p.level, p.field].filter(Boolean).join(" · "))}</small></td>
            <td>${esc(p.institution)}</td>
            <td>${esc(p.attendance)}</td>
            <td>${esc(p.food)}</td>
            <td>${Number(p.amount) > 0 ? esc(p.amount) + " ₪" : "—"}</td>
            <td>${Number(p.amount) > 0 ? `<input type="checkbox" data-f="paid"${p.paid ? " checked" : ""}${marks ? "" : " disabled"} aria-label="دفع">` : ""}</td>
            <td><input type="checkbox" data-f="attended"${p.attended ? " checked" : ""}${marks ? "" : " disabled"} aria-label="حضر"></td>
            <td class="contact">${waLink(p.phone)}${mailLink(p.email)}</td>
            <td><small>${esc([p.notes, p.poll ? "تصويت: " + p.poll : ""].filter(Boolean).join(" · "))}</small></td>
            ${editable ? `<td><button class="link danger" data-del title="حذف التسجيل">✕</button></td>` : ""}
          </tr>`).join("") || `<tr><td colspan="11" class="muted empty">لا تسجيلات بعد.</td></tr>`}</tbody>
        </table></div>
      </section>
      ${editable ? `<form class="card form" id="fMsg">
        <h2>✉️ رسالة لكل المسجّلين (${people.length})</h2>
        <p class="hint">تُرسَل بالبريد من سند خلال 10 دقائق تقريبًا. مثلًا عند تحديد القاعة أو تغيير الموعد.</p>
        <div class="f"><label for="inMsgSub">الموضوع</label><input id="inMsgSub" maxlength="200" placeholder="مثلًا: القاعة تحدّدت"></div>
        <div class="f"><label for="inMsgBody">الرسالة</label><textarea id="inMsgBody" rows="5" maxlength="5000" required></textarea></div>
        <div class="actions"><button class="btn" type="submit">إرسال للجميع</button><p class="err" aria-live="polite"></p></div>
        ${(msgs.data || []).length ? `<h3>رسائل سابقة</h3><ul class="msgs">${msgs.data.map((x) => `<li><strong>${esc(x.subject || "(بدون موضوع)")}</strong> · ${esc(status[x.status] || x.status)}${x.sent_count != null ? (x.status === "failed" ? ` (وصلت إلى ${x.sent_count} فقط)` : " إلى " + x.sent_count) : ""} · <small class="muted">${esc(dt(x.created_at))}</small></li>`).join("")}</ul>` : ""}
      </form>` : ""}`;
    fillBars(app);
    document.getElementById("bBack").addEventListener("click", () => { draw(); window.scrollTo(0, 0); });
    document.getElementById("pSearch").addEventListener("input", (e) => {
      const q = e.target.value.trim().toLowerCase();
      app.querySelectorAll("tbody tr[data-q]").forEach((tr) => { tr.hidden = q && !tr.dataset.q.includes(q); });
    });
    document.getElementById("bCsv").addEventListener("click", () => downloadCsv(`تسجيلات ${m.date} ${shortName(m.university)}`,
      ["الاسم", "البريد", "الهاتف", "المؤسسة", "المرحلة", "المجال", "الحضور", "الطعام", "المبلغ", "دفع", "حضر", "تصويت", "ملاحظات", "موافقة الخصوصية", "وقت التسجيل"],
      people.map((p) => [p.name, p.email, p.phone, p.institution, p.level, p.field, p.attendance, p.food, p.amount, p.paid ? "نعم" : "", p.attended ? "نعم" : "", p.poll, p.notes, yn(p.privacy_ok), new Date(p.created_at).toLocaleString("en-GB", { timeZone: "Asia/Jerusalem" })])));
    app.querySelectorAll("tbody input[data-f]").forEach((cb) => cb.addEventListener("change", async () => {
      const id = cb.closest("tr").dataset.id;
      const { error } = await sb.from("registrations").update({ [cb.dataset.f]: cb.checked }).eq("id", id);
      if (error) { cb.checked = !cb.checked; return toast(errText(error), true); }
      const reg = S.regs.find((x) => x.meetup_id === m.id && x.id === id); if (reg) reg[cb.dataset.f] = cb.checked;
    }));
    app.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", async () => {
      const tr = b.closest("tr");
      if (!confirm("حذف هذا التسجيل؟ لا يمكن التراجع.")) return;
      const { error } = await sb.from("registrations").delete().eq("id", tr.dataset.id);
      if (error) return toast(errText(error), true);
      toast("حُذف."); await refresh(); drawPeople(m);
    }));
    const f = document.getElementById("fMsg");
    if (f) f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const body = document.getElementById("inMsgBody").value.trim();
      const err = f.querySelector(".err");
      if (!body) return (err.textContent = "اكتبوا الرسالة.");
      if (!people.length) return (err.textContent = "لا يوجد مسجّلون بعد.");
      if (!confirm(`إرسال الرسالة إلى ${people.length} شخصًا؟`)) return;
      const { error } = await sb.from("meetup_messages").insert({ meetup_id: m.id, subject: document.getElementById("inMsgSub").value.trim() || null, body });
      if (error) return (err.textContent = errText(error));
      toast("ستُرسَل خلال 10 دقائق تقريبًا."); drawPeople(m);
    });
  }

  // ---------------------------------------------------------------------------
  // messages from the website's contact form («تواصلوا معنا»), admins only. The Google Form's sheet keeps its own copy.
  // ---------------------------------------------------------------------------
  const msgTitle = (x) => (x.kind === "آخر" && x.kind_other) || x.kind || "رسالة";
  const stamp = (t) => { const d = new Date(t), p = (n) => String(n).padStart(2, "0"); return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`; };
  const mailHref = (email, subject) => {
    const e = String(email || "").trim();
    if (!isEmail(e) || /[?&#%,;:/\\\s<>"']/.test(e)) return "";
    const at = e.lastIndexOf("@");
    return `mailto:${encodeURIComponent(e.slice(0, at))}@${e.slice(at + 1)}?subject=${encodeURIComponent(subject)}`;
  };
  function tabCount() {
    const t = app.querySelector('[data-tab="messages"]');
    if (t) t.textContent = "✉️ الرسائل" + (S.unread ? ` (${S.unread})` : "");
  }

  async function drawMessages(box) {
    box.innerHTML = `<p class="muted">جارٍ التحميل…</p>`;
    const { data, error } = await sb.from("contact_messages").select("*").order("created_at", { ascending: false }).limit(500);
    if (error) { box.innerHTML = `<section class="card"><p class="err">${esc(errText(error))}</p></section>`; return; }
    const list = data || [];
    S.unread = list.filter((x) => !x.read_at).length;
    tabCount();
    if (!list.length) { box.innerHTML = `<p class="muted empty">لا رسائل بعد. تصل هنا الرسائل من صفحة «تواصلوا معنا» في الموقع.</p>`; return; }
    box.innerHTML = `<section class="card">
      <p class="hint msg-hint">اضغطوا على رسالة لقراءتها كاملة. الرسائل غير المقروءة بخط عريض.</p>
      <div class="table-wrap"><table class="people msg-table">
        <thead><tr><th>التاريخ</th><th>الموضوع</th><th>الاسم</th><th>تواصل</th><th></th></tr></thead>
        <tbody>${list.map((x) => `<tr data-id="${esc(x.id)}" class="msg-row${x.read_at ? "" : " unread"}" tabindex="0" aria-label="فتح الرسالة">
          <td><small>${esc(stamp(x.created_at))}</small></td>
          <td><span class="msg-title">${esc(msgTitle(x))}</span><br><small class="muted">${esc(x.body.length > 90 ? x.body.slice(0, 90) + "…" : x.body)}</small></td>
          <td>${esc(x.name || "—")}</td>
          <td class="contact">${waLink(x.phone)}${mailLink(x.email)}</td>
          <td><button class="link danger" data-del title="حذف الرسالة">✕</button></td>
        </tr>`).join("")}</tbody>
      </table></div></section>`;
    const byId = (id) => list.find((x) => x.id === id);
    box.querySelectorAll("tr.msg-row").forEach((tr) => {
      const open = (e) => { if (e.target.closest("a, button")) return; openMessage(byId(tr.dataset.id), box); };
      tr.addEventListener("click", open);
      tr.addEventListener("keydown", (e) => { if (e.key === "Enter") open(e); });
    });
    box.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => deleteMessage(byId(b.closest("tr").dataset.id), box)));
  }

  async function deleteMessage(x, box) {
    if (!x || !confirm(`حذف الرسالة «${msgTitle(x)}»${x.name ? " من " + x.name : ""}؟ لا يمكن التراجع.`)) return false;
    const { error } = await sb.from("contact_messages").delete().eq("id", x.id);
    if (error) { toast(errText(error), true); return false; }
    toast("حُذفت.");
    drawMessages(box);
    return true;
  }

  function openMessage(x, box) {
    if (!x) return;
    const dlg = document.createElement("dialog");
    dlg.className = "msg-dialog";
    const wa = waNumber(x.phone), mail = mailHref(x.email, "رد من سند: " + msgTitle(x));
    const row = (k, v) => (v ? `<tr><th>${k}</th><td>${v}</td></tr>` : "");
    dlg.innerHTML = `
      <button class="link msg-close" type="button" aria-label="إغلاق">✕</button>
      <h2>${esc(msgTitle(x))}</h2>
      <p class="muted small">${esc(stamp(x.created_at))}${x.kind ? " · " + esc(x.kind) : ""}</p>
      <div class="msg-body">${esc(x.body)}</div>
      <table class="msg-meta">${row("الاسم", esc(x.name))}${row("البريد", x.email ? `<span dir="ltr">${esc(x.email)}</span>` : "")}${row("الهاتف", x.phone ? `<span dir="ltr">${esc(x.phone)}</span>` : "")}</table>
      ${!wa && !mail ? `<p class="hint">لم يترك المرسِل طريقة للتواصل.</p>` : ""}
      <div class="actions">
        ${wa ? `<a class="btn small wa-btn" href="https://wa.me/${wa}" target="_blank" rel="noopener">💬 واتساب</a>` : ""}
        ${mail ? `<a class="btn small" href="${esc(mail)}">✉️ بريد إلكتروني</a>` : ""}
        <button class="btn small danger" type="button" data-del>حذف</button>
      </div>`;
    document.body.appendChild(dlg);
    dlg.addEventListener("close", () => dlg.remove());
    dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); }); // a click outside the box closes it
    dlg.querySelector(".msg-close").addEventListener("click", () => dlg.close());
    dlg.querySelector("[data-del]").addEventListener("click", async () => { if (await deleteMessage(x, box)) dlg.close(); });
    dlg.showModal();
    // opened = read
    if (!x.read_at) {
      x.read_at = new Date().toISOString();
      sb.from("contact_messages").update({ read_at: x.read_at }).eq("id", x.id).then(({ error }) => {
        if (error) return;
        S.unread = Math.max(0, (S.unread || 0) - 1);
        tabCount();
        const tr = box.querySelector(`tr[data-id="${CSS.escape(x.id)}"]`);
        if (tr) tr.classList.remove("unread");
      });
    }
  }

  // ---------------------------------------------------------------------------
  // members (admins only): join requests and directory profiles waiting for approval
  // ---------------------------------------------------------------------------
  async function drawMembers(box) {
    box.innerHTML = `<p class="muted">جارٍ التحميل…</p>`;
    const [j, pr, nc] = await Promise.all([
      allRows(() => sb.from("join_requests").select("id, created_at, name, email, phone, institution, level, field, hometown, contact_ok, whatsapp_ok, whatsapp, whatsapp_at, admin_note, answers, decision, decision_reason, decided_at, decision_emailed_at").order("created_at", { ascending: false })),
      allRows(() => sb.from("profiles").select("*").eq("approved", false).order("created_at")),
      allRows(() => sb.from("name_changes").select("id, profile_id, old_name_ar, old_name_en, new_name_ar, new_name_en, changed_at").is("reviewed_at", null).order("changed_at")),
    ]);
    const renamed = (nc && nc.data) || [];
    // each join email in the directory: a basic card, a profile (approved or waiting), or nothing yet
    const st = await sb.rpc("admin_member_status");
    const status = new Map(((st && st.data) || []).map((x) => [x.email, x]));
    const decOf = (x) => x.decision || "pending";
    const dirCell = (x) => {
      const m = status.get(String(x.email || "").toLowerCase()) || {};
      const dir = st && st.error ? "" : m.has_profile ? (m.approved ? "✓ ملفه/ا في الدليل" : "ملف بانتظار الموافقة") : m.has_card ? "بطاقة أساسية في الدليل" : "";
      const mail = x.decision_emailed_at ? "✉️ أُرسل البريد" : "✉️ يُرسل البريد خلال دقائق";
      const undo = x.decision_emailed_at ? "" : '<br><button class="link small" data-undo>تراجع</button>';
      if (x.decision === "accepted") return `<small class="ok">✓ مقبول/ة</small><br><small class="muted">${mail}${dir ? " · " + dir : ""}</small>${undo}`;
      if (x.decision === "rejected") return `<small class="warn" title="${esc(x.decision_reason || "")}">✕ مرفوض/ة</small><br><small class="muted">${mail}</small>${undo}`;
      if (!x.email || !x.answers) return '<small class="muted">لا بريد في الطلب</small>';
      return '<button class="btn small" data-accept>✓ قبول</button> <button class="btn small ghost" data-reject>✕ رفض</button><br><button class="link small" data-card-look>👁 معاينة البطاقة</button>';
    };
    const nameLine = (ar, en) => `<strong>${esc(ar || "—")}</strong>${en ? ` · <span dir="ltr">${esc(en)}</span>` : ""}`;
    if (j.error) { box.innerHTML = `<p class="err">${esc(errText(j.error))}</p>`; return; }
    const all = j.data || [];
    const unis = [...new Set(all.map((x) => x.institution).filter(Boolean))].sort();
    box.innerHTML = `
      <section class="card">
        <h2>🙋 طلبات الانضمام (${all.length})</h2>
        <p class="hint">من استمارة الانضمام. أشّروا «في الواتساب» بعد إضافة الشخص لمجموعة سند، فيُحفظ متى ومن أضافه.
          كل طلب جديد فيه موافقة على الإضافة؛ الطلبات القديمة (من قبل سؤال الموافقة) تظهر بدون «✓ وافق»: لهؤلاء ابعثوا رابط الانضمام بدل الإضافة.
          <b>«✓ قبول»</b>: يصبح الشخص عضوًا، تُضاف بطاقته الأساسية إلى الدليل (لأعضاء سند فقط)، ويصله خلال دقائق بريد ترحيب (سنضيفه إلى المجموعات + إكمال «ملفي»). بعدها أضيفوه إلى الواتساب وأشّروا «في الواتساب».
          <b>«✕ رفض»</b>: اكتبوا السبب، ويصله في بريد. «تراجع» ممكن ما دام البريد لم يُرسل بعد. حين يحفظ المقبول ملفه في «ملفي» يُعتمد مباشرة.</p>
        <div class="bar filters">
          <input id="jSearch" placeholder="بحث بالاسم، البريد، أو البلدة…" aria-label="بحث">
          <select id="jUni" aria-label="المؤسسة"><option value="">كل المؤسسات</option>${unis.map((u) => `<option>${esc(u)}</option>`).join("")}</select>
          <select id="jDec" aria-label="العضوية"><option value="">كل الطلبات</option><option value="pending">بانتظار القرار (${all.filter((x) => !x.decision).length})</option><option value="accepted">مقبولون (${all.filter((x) => x.decision === "accepted").length})</option><option value="rejected">مرفوضون (${all.filter((x) => x.decision === "rejected").length})</option></select>
          <select id="jWa" aria-label="الواتساب"><option value="" selected>الواتساب: الكل</option><option value="no">لم يُضَف بعد</option><option value="yes">في الواتساب</option></select>
          <button class="btn small ghost" id="jCsv">تنزيل Excel</button>
          <button class="btn small ghost" id="jContacts" title="ملف جهات اتصال (Google Contacts) لمن يظهر في القائمة: الاسم الأول newnewsanad-الجامعة (وطلاب وخريجو البكالوريوس bachelorbachelor-الجامعة)، فيظهرون معًا في الهاتف مرتّبين حسب الجامعة">📇 جهات اتصال للهاتف</button>
          <button class="btn small ghost" id="jNews" title="كل من وافق على صفحة الخصوصية (وفيها تلقّي أخبار سند): من استمارة الانضمام ومن التسجيل للقاءات">📋 قائمة الأخبار</button>
        </div>
        <p class="muted small" id="jCount"></p>
        <div class="table-wrap"><table class="people">
          <thead><tr><th>التاريخ</th><th>الاسم</th><th>المؤسسة</th><th>اللقب</th><th>المجال</th><th>البلدة</th><th>تواصل</th><th>في الواتساب</th><th title="القبول يرسل بريد ترحيب ويضيف بطاقة أساسية إلى الدليل (لأعضاء سند فقط)">العضوية</th><th>ملاحظة</th></tr></thead>
          <tbody>${all.map((x) => `<tr data-id="${esc(x.id)}" data-uni="${esc(x.institution || "")}" data-wa="${x.whatsapp ? "yes" : "no"}" data-dec="${decOf(x)}" data-q="${esc([x.name, x.email, x.hometown].join(" ").toLowerCase())}">
            <td><small>${esc(dt(x.created_at))}</small></td><td><strong>${esc(x.name)}</strong></td><td>${esc(x.institution)}</td><td>${esc(x.level)}</td><td>${esc(x.field)}</td><td>${esc(x.hometown)}</td>
            <td class="contact">${x.contact_ok === false ? '<small class="muted">لم يوافق على التواصل</small>' : waLink(x.phone) + mailLink(x.email)}</td>
            <td><input type="checkbox" data-f="whatsapp"${x.whatsapp ? " checked" : ""} aria-label="في الواتساب">${x.whatsapp_ok === true ? ' <small class="ok" title="وافق على الإضافة">✓ وافق</small>' : x.whatsapp_ok === false ? '<br><small class="warn">لم يوافق على الإضافة: ابعثوا رابطًا</small>' : ""}${x.whatsapp_at ? `<br><small class="muted">${esc(dt(x.whatsapp_at))}</small>` : ""}</td>
            <td class="dir">${dirCell(x)}<br><button class="link small danger" data-jdel title="حذف الطلب نهائيًا، بدون إرسال بريد">🗑 حذف</button></td>
            <td><input class="note" data-f="admin_note" value="${esc(x.admin_note || "")}" maxlength="500" aria-label="ملاحظة"></td>
          </tr>`).join("")}</tbody>
        </table></div>
      </section>
      <section class="card">
        <h2>🪪 دليل الأعضاء: بانتظار الموافقة (${(pr.data || []).length})</h2>
        ${(pr.data || []).length ? (pr.data || []).map((p) => `<div class="pending" data-id="${esc(p.id)}">
          <p><strong>${esc(p.name_ar)}</strong>${p.name_en ? ` · <span dir="ltr">${esc(p.name_en)}</span>` : ""} · ${esc([p.university, p.field].filter(Boolean).join(" · "))}</p>
          ${p.bio ? `<p class="small">${esc(p.bio)}</p>` : ""}
          <p class="small muted">${({ public: "يريد الظهور للعموم", members: "لأعضاء سند فقط" }[p.visibility] || "مخفي")} · ${esc(dt(p.created_at))}</p>
          <button class="btn small" data-approve>موافقة</button>
          <button class="btn small ghost" data-look>👁 معاينة</button>
        </div>`).join("") : `<p class="muted">لا ملفات بانتظار الموافقة.</p>`}
      </section>
      <section class="card">
        <h2>✏️ تغيير الاسم (${renamed.length})</h2>
        <p class="hint">أعضاء غيّروا اسمهم بعد الموافقة على ملفهم. الملف يبقى ظاهرًا بالاسم الجديد؛ راجعوه هنا.
          «إرجاع للانتظار» يخفي الملف من الدليل وينقله إلى «بانتظار الموافقة».</p>
        ${renamed.length ? renamed.map((c) => `<div class="pending" data-nc="${esc(c.id)}" data-pid="${esc(c.profile_id)}">
          <p class="small muted">كان: ${nameLine(c.old_name_ar, c.old_name_en)}</p>
          <p>صار: ${nameLine(c.new_name_ar, c.new_name_en)}</p>
          <p class="small muted">${esc(dt(c.changed_at))}</p>
          <button class="btn small" data-nc-ok>✓ تمّت المراجعة</button>
          <button class="btn small ghost" data-nc-hold>إرجاع للانتظار</button>
        </div>`).join("") : `<p class="muted">لا تغييرات بانتظار المراجعة${nc && nc.error ? " (حدّثوا قاعدة البيانات)" : ""}.</p>`}
      </section>`;
    const rows = [...box.querySelectorAll("tbody tr[data-id]")];
    const apply = () => {
      const q = document.getElementById("jSearch").value.trim().toLowerCase(), u = document.getElementById("jUni").value, w = document.getElementById("jWa").value, dc = document.getElementById("jDec").value;
      let n = 0;
      rows.forEach((tr) => { tr.hidden = (q && !tr.dataset.q.includes(q)) || (u && tr.dataset.uni !== u) || (w && tr.dataset.wa !== w) || (dc && tr.dataset.dec !== dc); if (!tr.hidden) n++; });
      document.getElementById("jCount").textContent = `يظهر ${n} من ${rows.length}`;
    };
    ["jSearch", "jUni", "jWa", "jDec"].forEach((id) => document.getElementById(id).addEventListener(id === "jSearch" ? "input" : "change", apply));
    apply();
    document.getElementById("jCsv").addEventListener("click", () => {
      const shown = new Set(rows.filter((tr) => !tr.hidden).map((tr) => tr.dataset.id));
      downloadCsv("طلبات الانضمام", ["التاريخ", "الاسم", "البريد", "الهاتف", "المؤسسة", "اللقب", "المجال", "البلدة", "موافقة على التواصل", "موافقة على الإضافة", "في الواتساب", "ملاحظة"],
        all.filter((x) => shown.has(x.id)).map((x) => [new Date(x.created_at).toLocaleDateString("en-GB"), x.name, x.email, x.phone, x.institution, x.level, x.field, x.hometown, yn(x.contact_ok), yn(x.whatsapp_ok), x.whatsapp ? "نعم" : "", x.admin_note]));
    });
    // «📇 جهات اتصال للهاتف»: the people shown, as a Google Contacts file (it imports to Android and, through Google,
    // to an iPhone): first name «newnewsanad-<university>» («bachelorbachelor-<university>» for bachelor's students and
    // graduates) so they sit together in the phone, sorted by university;
    // the English name as the last name (the Arabic one as the nickname); labels «SANAD» and «SANAD-<university>» (Gmail can write to a whole label).
    // Not those who declined to be contacted.
    const UNI_SLUG = [["التخنيون", "technion"], ["حيفا", "haifa"], ["تل أبيب", "tau"], ["العبرية", "huji"], ["بن غوريون", "bgu"], ["بار إيلان", "biu"],
      ["وايزمان", "weizmann"], ["تل حاي", "telhai"], ["رايخمان", "reichman"], ["المفتوحة", "openu"], ["براودة", "braude"], ["خارج البلاد", "abroad"]];
    const uniSlug = (u) => (UNI_SLUG.find(([k]) => String(u || "").includes(k)) || [, "other"])[1];
    // bachelor's students and graduates (their degree: «بكالوريوس») apart: «bachelorbachelor-…»; everyone else «newnewsanad-…»
    const prefixOf = (x) => (/بكالوريوس|bachelor/i.test(x.level || "") ? "bachelorbachelor" : "newnewsanad");
    // the name in English (from the join form), and the Arabic one as the nickname, so both find them in the phone
    const enName = (x) => { const a = x.answers || {}; return [a["الاسم الشخصي بالإنجليزية"], a["اسم العائلة بالإنجليزية"]].map((t) => String(t || "").trim()).filter(Boolean).join(" "); };
    const localPhone = (ph) => { let d = String(ph || "").replace(/\D/g, ""); if (d.startsWith("972")) d = "0" + d.slice(3); return d; };
    document.getElementById("jContacts").addEventListener("click", () => {
      const shown = new Set(rows.filter((tr) => !tr.hidden).map((tr) => tr.dataset.id));
      const people = all.filter((x) => shown.has(x.id) && x.contact_ok !== false && (x.phone || x.email));
      if (!people.length) return toast("لا أحد في القائمة الحالية.");
      const blank = (n) => Array(n).fill("");
      downloadCsv("جهات اتصال سند", ["First Name", "Middle Name", "Last Name", "Phonetic First Name", "Phonetic Middle Name", "Phonetic Last Name", "Name Prefix", "Name Suffix", "Nickname", "File As", "Organization Name", "Organization Title", "Organization Department", "Birthday", "Notes", "Photo", "Labels", "E-mail 1 - Label", "E-mail 1 - Value", "Phone 1 - Label", "Phone 1 - Value"],
        people.sort((a, b) => prefixOf(a).localeCompare(prefixOf(b)) || uniSlug(a.institution).localeCompare(uniSlug(b.institution)) || String(a.name).localeCompare(String(b.name), "ar"))
          .map((x) => [`${prefixOf(x)}-${uniSlug(x.institution)}`, "", enName(x) || x.name || "", ...blank(5), enName(x) ? x.name || "" : "", "", "SANAD", "", x.institution || "", "", "", "", `* myContacts ::: SANAD ::: SANAD-${uniSlug(x.institution)}`, "* Email", x.email || "", "Mobile", localPhone(x.phone)]));
      toast(`نُزّل ملف فيه ${people.length} جهة اتصال.`);
    });
    // everyone who agreed to SANAD news: join answers that agreed to contact + registrants who ticked «أخبار سند» (one row per email)
    document.getElementById("jNews").addEventListener("click", async () => {
      const r = await allRows(() => sb.from("registrations").select("name, email, phone, institution, created_at").eq("privacy_ok", true).order("created_at", { ascending: false }));
      if (r.error) return toast(errText(r.error), true);
      const seen = new Set(), out = [];
      [...all.filter((x) => x.contact_ok === true).map((x) => [x, "استمارة الانضمام"]), ...(r.data || []).map((x) => [x, "تسجيل للقاء"])].forEach(([x, from]) => {
        const k = String(x.email || "").toLowerCase().trim();
        if (!k || seen.has(k)) return;
        seen.add(k); out.push([x.name, x.email, x.phone, x.institution, from]);
      });
      if (!out.length) return toast("لا أحد في القائمة بعد.");
      downloadCsv("قائمة أخبار سند", ["الاسم", "البريد", "الهاتف", "المؤسسة", "من أين"], out);
    });
    box.querySelectorAll("tbody [data-f]").forEach((el) => el.addEventListener("change", async () => {
      const tr = el.closest("tr"), v = el.type === "checkbox" ? el.checked : el.value.trim() || null;
      const { error } = await sb.from("join_requests").update({ [el.dataset.f]: v }).eq("id", tr.dataset.id);
      if (error) { if (el.type === "checkbox") el.checked = !el.checked; return toast(errText(error), true); }
      const x = all.find((y) => y.id === tr.dataset.id); if (x) x[el.dataset.f] = v;
      if (el.dataset.f === "whatsapp") { tr.dataset.wa = v ? "yes" : "no"; toast(v ? "سُجّل: في الواتساب." : "أُلغي."); }
      else toast("حُفظت الملاحظة.");
    }));
    // «➕ إضافة للدليل»: a basic card from the join answers (name, stage, institution, field, links; never the
    // email, phone or date of birth), shown to SANAD members until the person saves «ملفي»
    // the basic card from the join answers: name, stage, institution, field, links (never email, phone or birth date)
    const makeCard = async (x) => {
      if (!window.SanadProfile) throw new Error("تعذّر تحميل أداة البطاقة. حدّثوا الصفحة.");
      const card = await window.SanadProfile.fromAnswers(x.answers || {});
      ["_fromJoin", "contact_email", "phone", "email"].forEach((k) => delete card[k]);
      if (!card.name_ar && !card.name_en) throw new Error("لا اسم في الإجابات");
      return card;
    };
    const rowOf = (b) => all.find((y) => y.id === b.closest("tr").dataset.id);
    const mailOf = (x) => String(x.email || "").toLowerCase().trim();
    const decide = async (x, decision, reason) => {
      const { error } = await sb.from("join_requests").update({ decision, decision_reason: reason || null }).eq("id", x.id);
      if (error) throw error;
    };
    // «✓ قبول»: the card in the directory, then the decision (the Apps Script emails it)
    box.querySelectorAll("[data-accept]").forEach((b) => b.addEventListener("click", async () => {
      const x = rowOf(b);
      b.disabled = true;
      try {
        const m = status.get(mailOf(x)) || {};
        if (!m.has_profile) { const { error } = await sb.from("member_cards").upsert({ email: mailOf(x), card: await makeCard(x) }); if (error) throw error; }
        // a profile they already saved in «ملفي» is approved with them
        let note = "";
        if (m.has_profile && !m.approved) { const r = await sb.rpc("admin_approve_by_email", { e: mailOf(x) }); if (r.error) note = " وافقوا على ملفه/ا أدناه في «بانتظار الموافقة»."; }
        await decide(x, "accepted");
        toast(`قُبل/ت ${x.name}. يصله/ا بريد الترحيب خلال دقائق.${note}`); drawMembers(box);
      } catch (err) { b.disabled = false; toast(errText(err), true); }
    }));
    // «✕ رفض»: the reason first (it goes in the email)
    box.querySelectorAll("[data-reject]").forEach((b) => b.addEventListener("click", () => {
      const x = rowOf(b), td = b.closest("td");
      td.innerHTML = `<textarea class="note" rows="3" maxlength="1000" placeholder="سبب الرفض (يصل في البريد)" aria-label="سبب الرفض"></textarea>
        <br><button class="btn small" data-send>إرسال الرفض</button> <button class="link small" data-cancel>إلغاء</button>`;
      const ta = td.querySelector("textarea"); ta.focus();
      td.querySelector("[data-cancel]").addEventListener("click", () => drawMembers(box));
      td.querySelector("[data-send]").addEventListener("click", async (e) => {
        if (!ta.value.trim()) { ta.focus(); return toast("اكتبوا سبب الرفض أولًا.", true); }
        e.target.disabled = true;
        try {
          await decide(x, "rejected", ta.value.trim());
          await sb.from("member_cards").delete().eq("email", mailOf(x)); // (no card for a rejected request)
          toast(`رُفض الطلب. يصل البريد مع السبب خلال دقائق.`); drawMembers(box);
        } catch (err) { e.target.disabled = false; toast(errText(err), true); }
      });
    }));
    // «🗑 حذف»: the request is deleted for good (no email); its basic card leaves the directory too.
    // A profile the person already saved in «ملفي» stays (delete it from the directory if needed).
    box.querySelectorAll("[data-jdel]").forEach((b) => b.addEventListener("click", () => {
      const x = rowOf(b), td = b.closest("td"), before = td.innerHTML;
      td.innerHTML = `<small class="warn">حذف طلب ${esc(x.name || "")} نهائيًا؟</small><br><button class="btn small danger" data-yes>نعم، احذفوا</button> <button class="link small" data-no>إلغاء</button>`;
      td.querySelector("[data-no]").addEventListener("click", () => drawMembers(box));
      td.querySelector("[data-yes]").addEventListener("click", async (e) => {
        e.target.disabled = true;
        const { error } = await sb.from("join_requests").delete().eq("id", x.id);
        if (error) { td.innerHTML = before; return toast(errText(error), true); }
        if (!all.some((y) => y.id !== x.id && mailOf(y) === mailOf(x))) await sb.from("member_cards").delete().eq("email", mailOf(x));
        toast("حُذف الطلب."); drawMembers(box);
      });
    }));
    // «تراجع»: only before the email went out; an acceptance also takes the basic card out of the directory
    box.querySelectorAll("[data-undo]").forEach((b) => b.addEventListener("click", async () => {
      const x = rowOf(b);
      try {
        const { data, error } = await sb.from("join_requests").update({ decision: null, decision_reason: null }).eq("id", x.id).is("decision_emailed_at", null).select("id");
        if (error) throw error;
        if (!data || !data.length) { toast("البريد أُرسل قبل لحظات، فلا يمكن التراجع عنه.", true); return drawMembers(box); }
        if (x.decision === "accepted") await sb.from("member_cards").delete().eq("email", mailOf(x));
        toast("أُلغي القرار، ولن يُرسل البريد."); drawMembers(box);
      } catch (err) { toast(errText(err), true); }
    }));
    // «👁 معاينة»: the profile (or the basic card) opens in the members directory, exactly as members will see it
    const look = (profile) => {
      try { localStorage.setItem("sanad-look", JSON.stringify(profile)); } catch (e) { return toast("تعذّرت المعاينة في هذا المتصفح.", true); }
      window.open("../members.html?look=1", "_blank", "noopener");
    };
    box.querySelectorAll("[data-look]").forEach((b) => b.addEventListener("click", () => {
      const p = (pr.data || []).find((x) => x.id === b.closest(".pending").dataset.id);
      if (p) look(p);
    }));
    box.querySelectorAll("[data-card-look]").forEach((b) => b.addEventListener("click", async () => {
      try { look({ ...(await makeCard(rowOf(b))), id: "preview0", _card: true }); } catch (err) { toast(errText(err), true); }
    }));
    // a name change: reviewed (stays as it is), or the profile goes back to waiting for approval
    const reviewed = (id) => sb.from("name_changes").update({ reviewed_at: new Date().toISOString(), reviewed_by: S.user.id }).eq("id", id);
    box.querySelectorAll("[data-nc-ok]").forEach((b) => b.addEventListener("click", async () => {
      const row = b.closest("[data-nc]");
      const { error } = await reviewed(row.dataset.nc);
      if (error) return toast(errText(error), true);
      toast("تمّت المراجعة."); row.remove();
    }));
    box.querySelectorAll("[data-nc-hold]").forEach((b) => b.addEventListener("click", async () => {
      const row = b.closest("[data-nc]");
      const { error } = await sb.from("profiles").update({ approved: false }).eq("id", row.dataset.pid);
      if (error) return toast(errText(error), true);
      await reviewed(row.dataset.nc);
      toast("أُخفي الملف وعاد إلى «بانتظار الموافقة»."); drawMembers(box);
    }));
    box.querySelectorAll("[data-approve]").forEach((b) => b.addEventListener("click", async () => {
      const id = b.closest(".pending").dataset.id;
      const { error } = await sb.from("profiles").update({ approved: true }).eq("id", id);
      if (error) return toast(errText(error), true);
      toast("تمّت الموافقة."); b.closest(".pending").remove();
    }));
  }

  // ---------------------------------------------------------------------------
  // ---------------------------------------------------------------------------
  // «🤝 سندك» (admins + the Sanadak team): mentors and their mentees, one WhatsApp button each with a message
  // written once and personalised per person. Who was messaged / their answer / a note are saved for the whole team.
  // ---------------------------------------------------------------------------
  const SDK_TEXT_KEY = "sanad-sanadak-texts";
  const SDK_DEFAULT = {
    mentor: "مرحبا {الاسم الكامل} 🌿\nمعك فريق «سندك» من سند. بنذكّرك إنه اللقاء الافتتاحي لبرنامج الإرشاد بكرا. هل رح تقدر/ي تيجي؟",
    mentee: "مرحبا {الاسم الكامل} 🌿\nمعك فريق «سندك» من سند. بنذكّرك إنه اللقاء الافتتاحي لبرنامج الإرشاد بكرا، ورح تتعرّف/ي هناك على {المرشد}. هل رح تقدر/ي تيجي؟",
  };
  const SDK_ANS = { yes: "✅ جاي/ة", maybe: "🤔 مش متأكد/ة", no: "❌ مش جاي/ة" };
  async function drawSanadak(box) {
    box.innerHTML = `<p class="muted">جارٍ التحميل…</p>`;
    const [p, t] = await Promise.all([
      sb.from("sanadak_people").select("*").order("created_at"),
      S.admin ? sb.from("sanadak_team").select("*").order("added_at") : Promise.resolve({ data: [] }),
    ]);
    if (p.error) { box.innerHTML = `<p class="err">${esc(/sanadak_people/.test(p.error.message || "") || p.error.code === "42P01" ? "بيانات سندك لم تُرفع بعد: شغّلوا الملف 2026-12-sanadak.sql في Supabase." : errText(p.error))}</p>`; return; }
    const people = p.data || [], byId = new Map(people.map((x) => [x.id, x]));
    let texts = {};
    try { texts = JSON.parse(localStorage.getItem(SDK_TEXT_KEY) || "{}"); } catch (e) { /* ignore */ }
    texts = { ...SDK_DEFAULT, ...texts };
    const first = (n) => String(n || "").trim().split(/\s+/)[0];
    const menteesOf = (m) => people.filter((x) => x.mentor_id === m.id);
    const message = (x) => {
      const mentor = x.mentor_id && byId.get(x.mentor_id);
      return (texts[x.role] || "")
        .replaceAll("{الاسم}", first(x.name))
        .replaceAll("{الاسم الكامل}", x.name)
        .replaceAll("{المرشد}", mentor ? mentor.name : "المرشد/ة تبعك")
        .replaceAll("{الطلاب}", menteesOf(x).map((y) => y.name).join(" و") || "");
    };
    // mentors in order, each followed by their mentees; then mentees with no mentor
    const order = [];
    people.filter((x) => x.role === "mentor").forEach((m) => { order.push(m); menteesOf(m).forEach((y) => order.push(y)); });
    const isMentor = (id) => { const m = id && byId.get(id); return !!(m && m.role === "mentor"); };
    people.filter((x) => x.role === "mentee" && !isMentor(x.mentor_id)).forEach((y) => order.push(y));
    const mentors = people.filter((x) => x.role === "mentor").sort((a, b) => a.name.localeCompare(b.name, "ar"));

    const row = (x) => {
      const wa = waNumber(x.phone), mentee = x.role === "mentee";
      const mentor = mentee && isMentor(x.mentor_id) && byId.get(x.mentor_id);
      const kids = mentee ? [] : menteesOf(x);
      return `<tr data-id="${esc(x.id)}" data-role="${esc(x.role)}" class="${mentee ? "sdk-mentee" : "sdk-mentor"}">
        <td><strong>${esc(x.name)}</strong> <small class="muted">${mentee ? "طالب/ة" : "مرشد/ة"}</small>
          <button class="link sdk-edit" type="button" title="تعديل">✏️ تعديل</button>
          <br><small class="muted">${esc([x.institution, x.field].filter(Boolean).join(" · "))}</small>
          <br><small>${mentee ? (mentor ? `المرشد/ة: <strong>${esc(mentor.name)}</strong>` : `<span class="warn">بلا مرشد/ة بعد</span>`)
            : kids.length ? `الطلاب: ${esc(kids.map((k) => k.name).join("، "))}` : `<span class="warn">بلا طلاب بعد</span>`}</small></td>
        <td class="contact">${wa
          ? `<a class="btn small wa-btn sdk-wa" href="https://wa.me/${wa}" target="_blank" rel="noopener">💬 واتساب</a><br><small class="muted" dir="ltr">${esc(x.phone)}</small>`
          : `<input class="note sdk-phone" dir="ltr" inputmode="tel" placeholder="أضيفوا رقمًا" aria-label="رقم الهاتف">`}
          ${x.messaged_at ? `<br><small class="ok">أُرسلت ${esc(new Date(x.messaged_at).toLocaleString("ar-PS-u-nu-latn", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }))}</small>` : ""}</td>
        <td><select class="sdk-ans" aria-label="الجواب"><option value="">— الجواب —</option>${Object.entries(SDK_ANS).map(([k, l]) => `<option value="${k}"${x.answer === k ? " selected" : ""}>${l}</option>`).join("")}</select></td>
        <td><input class="note sdk-note" value="${esc(x.note || "")}" placeholder="ملاحظة" aria-label="ملاحظة"></td>
      </tr>`;
    };
    const count = (f) => people.filter(f).length;
    const team = t.data || [];
    box.innerHTML = `
      <section class="card">
        <h2>🤝 سندك: المرشدون والطلاب</h2>
        <div class="kpis">
          <div class="kpi"><strong>${count((x) => x.role === "mentor")} · ${count((x) => x.role === "mentee")}</strong><span>مرشدون · طلاب</span></div>
          <div class="kpi"><strong>${count((x) => x.messaged_at)}</strong><span>أُرسلت لهم رسالة</span></div>
          <div class="kpi"><strong>${count((x) => x.answer === "yes")}</strong><span>جايين</span><small>${count((x) => x.answer === "maybe")} مش متأكدين · ${count((x) => x.answer === "no")} مش جايين</small></div>
        </div>
        <p class="hint">اكتبوا الرسالة مرة واحدة. عند الضغط على «💬 واتساب» تُفتح محادثة مع الشخص والرسالة جاهزة باسمه، ويُسجَّل أنها أُرسلت. بعد ما يرد، اختاروا جوابه.
          في النص: <code>{الاسم}</code> الاسم الأول، <code>{الاسم الكامل}</code>، <code>{المرشد}</code> اسم مرشد/ة الطالب/ة، <code>{الطلاب}</code> أسماء طلاب المرشد/ة. النص محفوظ على هذا الجهاز فقط.</p>
        <div class="stats-2">
          <div><label for="sdkTmentor">رسالة للمرشدين</label><textarea id="sdkTmentor" rows="5">${esc(texts.mentor)}</textarea></div>
          <div><label for="sdkTmentee">رسالة للطلاب</label><textarea id="sdkTmentee" rows="5">${esc(texts.mentee)}</textarea></div>
        </div>
        <div class="bar filters">
          <button class="btn small" type="button" id="sdkNew">+ إضافة مرشد/ة أو طالب/ة</button>
          <input id="sdkSearch" type="search" placeholder="بحث بالاسم" aria-label="بحث بالاسم">
          <select id="sdkRole" aria-label="من"><option value="">الكل</option><option value="mentor">المرشدون</option><option value="mentee">الطلاب</option></select>
          <label class="check"><input type="checkbox" id="sdkTodo"> لم تُرسل لهم بعد</label>
        </div>
        <div class="table-wrap"><table class="people sdk"><thead><tr><th>الاسم</th><th>تواصل</th><th>الجواب</th><th>ملاحظة</th></tr></thead>
          <tbody>${order.map(row).join("")}</tbody></table></div>
      </section>
      ${S.admin ? `<section class="card">
        <h2>🔑 من يستطيع فتح هذه الصفحة</h2>
        <p class="hint">المديرون، وأي بريد هنا (مثلًا متطوعة من فريق الإرشاد). تدخل إلى صفحة الإدارة ببريدها وترى تبويب «سندك» فقط.</p>
        <ul class="msgs">${team.map((m) => `<li><span dir="ltr">${esc(m.email)}</span>${m.name ? " · " + esc(m.name) : ""} <button class="link" data-del-team="${esc(m.email)}">إزالة</button></li>`).join("") || `<li class="muted">لا أحد بعد.</li>`}</ul>
        <form id="sdkAdd" class="bar"><input id="sdkAddMail" type="email" dir="ltr" placeholder="email@example.com" required aria-label="البريد"><input id="sdkAddName" placeholder="الاسم (اختياري)" aria-label="الاسم"><button class="btn" type="submit">إضافة</button></form>
      </section>` : ""}`;

    // the message texts (this device only)
    ["mentor", "mentee"].forEach((r) => box.querySelector("#sdkT" + r).addEventListener("input", (e) => {
      texts[r] = e.target.value;
      localStorage.setItem(SDK_TEXT_KEY, JSON.stringify({ mentor: texts.mentor, mentee: texts.mentee }));
    }));
    // filters
    const filter = () => {
      const q = box.querySelector("#sdkSearch").value.trim(), r = box.querySelector("#sdkRole").value, todo = box.querySelector("#sdkTodo").checked;
      box.querySelectorAll("tbody tr[data-id]").forEach((tr) => {
        const x = byId.get(tr.dataset.id);
        tr.hidden = (q && !x.name.includes(q)) || (r && x.role !== r) || (todo && !!x.messaged_at);
      });
    };
    ["sdkSearch", "sdkRole", "sdkTodo"].forEach((id) => box.querySelector("#" + id).addEventListener(id === "sdkSearch" ? "input" : "change", filter));
    const save = async (x, patch) => {
      const { error } = await sb.from("sanadak_people").update(patch).eq("id", x.id);
      if (error) { toast(errText(error), true); return false; }
      Object.assign(x, patch); return true;
    };
    // add / edit one person: a form row in the table
    const form = (x, tr) => {
      box.querySelectorAll("tr.sdk-form").forEach((r) => r.remove());
      const v = x || { role: "mentee" };
      const f = document.createElement("tr");
      f.className = "sdk-form";
      f.innerHTML = `<td colspan="4"><form class="card">
        <div class="grid">
          <div class="f"><label>الاسم الكامل</label><input name="name" required maxlength="120" value="${esc(v.name || "")}"></div>
          <div class="f"><label>الدور</label><select name="role"><option value="mentor"${v.role === "mentor" ? " selected" : ""}>مرشد/ة</option><option value="mentee"${v.role === "mentee" ? " selected" : ""}>طالب/ة</option></select></div>
          <div class="f sdk-mentor-pick"><label>المرشد/ة</label><select name="mentor_id"><option value="">— بلا مرشد/ة بعد —</option>${mentors.filter((m) => m.id !== v.id).map((m) => `<option value="${esc(m.id)}"${v.mentor_id === m.id ? " selected" : ""}>${esc(m.name)}</option>`).join("")}</select></div>
          <div class="f"><label>الهاتف</label><input name="phone" dir="ltr" inputmode="tel" maxlength="30" value="${esc(v.phone || "")}"></div>
          <div class="f"><label>البريد</label><input name="email" dir="ltr" type="email" maxlength="200" value="${esc(v.email || "")}"></div>
          <div class="f"><label>المؤسسة</label><input name="institution" maxlength="120" value="${esc(v.institution || "")}"></div>
          <div class="f"><label>المجال</label><input name="field" maxlength="200" value="${esc(v.field || "")}"></div>
        </div>
        <div class="actions" style="margin-top:4px">
          <button class="btn" type="submit">${x ? "حفظ" : "إضافة"}</button>
          <button class="btn ghost" type="button" data-cancel>إلغاء</button>
          ${x && S.admin ? `<button class="btn danger" type="button" data-del>حذف</button>` : ""}
        </div></form></td>`;
      if (tr) tr.after(f); else box.querySelector("tbody").prepend(f);
      const fm = f.querySelector("form"), role = fm.elements.role, pick = f.querySelector(".sdk-mentor-pick");
      const sync = () => { pick.hidden = role.value !== "mentee"; };
      role.addEventListener("change", sync); sync();
      fm.elements.name.focus();
      f.querySelector("[data-cancel]").addEventListener("click", () => f.remove());
      const del = f.querySelector("[data-del]");
      if (del) del.addEventListener("click", async () => {
        if (!confirm(`حذف ${x.name} من القائمة؟`)) return;
        const { error } = await sb.from("sanadak_people").delete().eq("id", x.id);
        if (error) toast(errText(error), true); else { toast("حُذف."); drawSanadakKeep(box); }
      });
      fm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const el = fm.elements, t = (k) => el[k].value.trim() || null;
        const phone = t("phone");
        if (phone && !waNumber(phone)) { toast("رقم الهاتف غير صحيح.", true); return; }
        const row = { name: t("name"), role: el.role.value, phone, email: t("email"), institution: t("institution"), field: t("field"),
          mentor_id: el.role.value === "mentee" ? el.mentor_id.value || null : null };
        if (!row.name) return;
        fm.querySelector("[type=submit]").disabled = true;
        const { error } = x ? await sb.from("sanadak_people").update(row).eq("id", x.id) : await sb.from("sanadak_people").insert(row);
        if (error) { fm.querySelector("[type=submit]").disabled = false; toast(/row-level|policy/i.test(error.message || "") ? "لا صلاحية للإضافة: شغّلوا تحديث SQL الأخير." : errText(error), true); return; }
        toast(x ? "حُفظ." : "أُضيف."); drawSanadakKeep(box);
      });
    };
    box.querySelector("#sdkNew").addEventListener("click", () => form(null, null));
    box.querySelectorAll("tbody tr").forEach((tr) => {
      const x = byId.get(tr.dataset.id);
      tr.querySelector(".sdk-edit").addEventListener("click", () => form(x, tr));
      const a = tr.querySelector(".sdk-wa");
      // the link gets the personalised text at click time (so edits to the text count), then "sent" is saved
      if (a) a.addEventListener("click", () => {
        a.href = `https://wa.me/${waNumber(x.phone)}?text=${encodeURIComponent(message(x))}`;
        save(x, { messaged_at: new Date().toISOString() }).then((ok) => ok && setTimeout(() => drawSanadakKeep(box), 400));
      });
      tr.querySelector(".sdk-ans").addEventListener("change", (e) => save(x, { answer: e.target.value || null }).then((ok) => ok && toast("حُفظ.")));
      tr.querySelector(".sdk-note").addEventListener("change", (e) => save(x, { note: e.target.value.trim() || null }).then((ok) => ok && toast("حُفظ.")));
      const ph = tr.querySelector(".sdk-phone");
      if (ph) ph.addEventListener("change", (e) => {
        const v = e.target.value.trim();
        if (!waNumber(v)) { toast("رقم غير صحيح.", true); return; }
        save(x, { phone: v }).then((ok) => ok && drawSanadakKeep(box));
      });
    });
    // admins: the team
    box.querySelectorAll("[data-del-team]").forEach((b) => b.addEventListener("click", async () => {
      const { error } = await sb.from("sanadak_team").delete().eq("email", b.dataset.delTeam);
      if (error) toast(errText(error), true); else drawSanadakKeep(box);
    }));
    const fa = box.querySelector("#sdkAdd");
    if (fa) fa.addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = box.querySelector("#sdkAddMail").value.trim().toLowerCase(), name = box.querySelector("#sdkAddName").value.trim() || null;
      if (!isEmail(email)) { toast("اكتبوا بريدًا صحيحًا.", true); return; }
      const { error } = await sb.from("sanadak_team").upsert({ email, name });
      if (error) toast(errText(error), true); else drawSanadakKeep(box);
    });
    box._sdkFilter = filter;
  }
  // redraw but keep the search/filters and the scroll position
  async function drawSanadakKeep(box) {
    const keep = ["sdkSearch", "sdkRole", "sdkTodo"].map((id) => { const el = box.querySelector("#" + id); return el && (el.type === "checkbox" ? el.checked : el.value); });
    const y = window.scrollY;
    await drawSanadak(box);
    ["sdkSearch", "sdkRole", "sdkTodo"].forEach((id, i) => { const el = box.querySelector("#" + id); if (el) { if (el.type === "checkbox") el.checked = keep[i]; else el.value = keep[i] || ""; } });
    if (box._sdkFilter) box._sdkFilter();
    window.scrollTo(0, y);
  }

  // ---------------------------------------------------------------------------
  // «🙋 المتطوّعون» (admins): the volunteer form's answers (public.volunteer_requests, filled by the form's
  // Apps Script VolunteerForm.gs). Each has a status, the team they were placed in, and a note.
  // ---------------------------------------------------------------------------
  const VOL_STATUS = { new: "🆕 جديد", interview: "🗣️ مقابلة", accepted: "✅ ضُمّ/ت", postponed: "⏸️ تأجيل", rejected: "❌ رفض" };
  // the teams as the website names them (data/team.json), and the form's choices mapped to them
  const VOL_TEAMS = ["المجتمعات المحلية", "التواصل الاجتماعي", "الإرشاد والتوجيه الأكاديمي والمهني", "ملتقيات سند (Meetups)", "مجتمع باحثي ما بعد الدكتوراه العرب", "الشراكات والتعاون", "موقع سند", "منسّق/ة شؤون المتطوّعين", "فرص ومنح"];
  const VOL_MAP = [[/اللقاءات الشهرية|المجتمعات المحلية/, 0], [/السوشال|التواصل الاجتماعي/, 1], [/المينتور|الإرشاد/, 2], [/الميت|Meetups|ملتقيات/, 3], [/ما بعد الدكتوراه/, 4], [/الشراكات/, 5], [/موقع سند/, 6], [/شؤون المتطوّعين/, 7], [/^فرص ومنح/, 8]];
  // «فريق السوشال ميديا: التصوير، …» -> «التواصل الاجتماعي»
  const volTeamName = (t) => { const head = String(t).split(":")[0]; const m = VOL_MAP.find(([re]) => re.test(head)); return m ? VOL_TEAMS[m[1]] : head.replace(/^فريق\s+/, "").trim(); };
  const VOL_TEXT_KEY = "sanad-volunteer-text";
  const VOL_DEFAULT = "مرحبا {الاسم} 🌿\nمعك فريق سند. شكرًا إنك سجّلت/ي للتطوّع معنا! حابّين نحكي معك شوي عن {المجالات} ونشوف وين بتحب/ي تكون/ي. إيمتى بناسبك نحكي؟";
  async function drawVolunteers(box) {
    box.innerHTML = `<p class="muted">جارٍ التحميل…</p>`;
    const [r, vt] = await Promise.all([
      allRows(() => sb.from("volunteer_requests").select("*").order("created_at", { ascending: false })),
      sb.from("volunteer_team").select("*").order("added_at").then((x) => x, () => ({})),
    ]);
    const viewers = (vt && vt.data) || [];
    if (r.error) { box.innerHTML = `<p class="err">${esc(/volunteer_requests/.test(r.error.message || "") || r.error.code === "42P01" ? "جدول المتطوّعين غير موجود بعد: شغّلوا الملف 2026-12-volunteers.sql في Supabase." : errText(r.error))}</p>`; return; }
    const all = r.data || [], byId = new Map(all.map((x) => [x.id, x]));
    const picks = (x) => String(x.teams || "").split(" | ").filter(Boolean).map(volTeamName);
    const count = (st) => all.filter((x) => x.status === st).length;
    const when = (d) => new Date(d).toLocaleDateString("ar-PS-u-nu-latn", { day: "numeric", month: "numeric", year: "2-digit", timeZone: "Asia/Jerusalem" });
    const teamOpts = [...new Set([...VOL_TEAMS, ...all.map((x) => x.team).filter(Boolean)])];
    let text = VOL_DEFAULT;
    try { text = localStorage.getItem(VOL_TEXT_KEY) || VOL_DEFAULT; } catch (e) { /* ignore */ }
    const andList = (a) => (a.length < 2 ? a.join("") : a.length === 2 ? a[0] + " و" + a[1] : a.slice(0, -1).join("، ") + "، و" + a[a.length - 1]);
    const message = (x) => text
      .replaceAll("{الاسم الكامل}", x.name || "")
      .replaceAll("{الاسم}", String(x.name || "").trim().split(/\s+/)[0])
      .replaceAll("{الفريق}", x.team || "الفريق")
      .replaceAll("{المجالات}", andList(picks(x)) || "المجالات اللي اخترتها");
    const allPicks = [...new Set(all.flatMap(picks))];
    const row = (x) => {
      const wa = waNumber(x.phone);
      return `<tr data-id="${esc(x.id)}">
        <td><strong>${esc(x.name || "—")}</strong> <small class="muted">${esc(when(x.created_at))}</small>
          <br><small class="muted">${esc([x.institution, x.level, x.field].filter(Boolean).join(" · "))}</small>
          <br><small>${picks(x).map((t) => `<span class="vol-chip">${esc(t)}</span>`).join(" ")}</small>
          <br><small class="muted">${esc([x.hours && "⏱ " + x.hours + " بالأسبوع", x.lead && "مسؤولية فريق: " + x.lead].filter(Boolean).join(" · "))}</small>
          <br><button type="button" class="btn small vol-open">فتح</button> <button type="button" class="btn small vol-roster">➕ للفريق</button></td>
        <td class="contact">${wa ? `<a class="btn small wa-btn vol-wa" href="https://wa.me/${wa}" target="_blank" rel="noopener">💬 واتساب</a>` : ""}
          <br><small class="muted" dir="ltr">${esc(x.phone || "")}</small>${x.email ? ` <a href="mailto:${esc(x.email)}" title="${esc(x.email)}">✉️</a>` : ""}
          ${x.messaged_at ? `<br><small class="ok">أُرسلت ${esc(new Date(x.messaged_at).toLocaleString("ar-PS-u-nu-latn", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }))}</small>` : ""}</td>
        <td><select class="vol-status" aria-label="الوضع">${Object.entries(VOL_STATUS).map(([k, l]) => `<option value="${k}"${x.status === k ? " selected" : ""}>${l}</option>`).join("")}</select>
          <select class="vol-team" aria-label="الفريق"><option value="">— الفريق —</option>${teamOpts.map((t) => `<option${x.team === t ? " selected" : ""}>${esc(t)}</option>`).join("")}</select></td>
        <td><textarea class="note vol-note" rows="2" placeholder="ملاحظة" aria-label="ملاحظة">${esc(x.admin_note || "")}</textarea>
          ${S.admin ? `<br><button type="button" class="link danger vol-del">🗑️ حذف</button>` : ""}</td>
      </tr>`;
    };
    box.innerHTML = `
      <section class="card">
        <h2>🙋 المتطوّعون</h2>
        <div class="kpis">
          <div class="kpi"><strong>${all.length}</strong><span>سجّلوا للتطوّع</span><small>${count("new")} جدد بانتظار التواصل</small></div>
          <div class="kpi"><strong>${count("interview")}</strong><span>مقابلة</span></div>
          <div class="kpi"><strong>${count("accepted")}</strong><span>ضُمّوا لفريق</span><small>${count("postponed")} تأجيل · ${count("rejected")} رفض</small></div>
        </div>
        <p class="hint">الإجابات تصل من استمارة التطوّع (في الموقع أو في Google). غيّروا الوضع واختاروا الفريق واكتبوا ملاحظة: كل شيء يُحفظ فورًا.
          عند الضغط على «💬 واتساب» تُفتح محادثة والرسالة أدناه جاهزة باسم الشخص، ويُسجَّل أنها أُرسلت.
          في النص: <code>{الاسم}</code> الاسم الأول، <code>{الاسم الكامل}</code>، <code>{المجالات}</code> المجالات التي اختارها، <code>{الفريق}</code> الفريق الذي ضُمّ إليه. النص محفوظ على هذا الجهاز فقط.</p>
        <label for="volText">رسالة الواتساب</label><textarea id="volText" rows="4">${esc(text)}</textarea>
        <div class="bar filters">
          <input id="volSearch" type="search" placeholder="بحث بالاسم أو المؤسسة" aria-label="بحث">
          <select id="volStatus" aria-label="الوضع"><option value="">كل الأوضاع</option>${Object.entries(VOL_STATUS).map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select>
          <select id="volPick" aria-label="اختاروا"><option value="">كل المجالات</option>${allPicks.map((t) => `<option>${esc(t)}</option>`).join("")}</select>
        </div>
        ${all.length ? `<div class="table-wrap"><table class="people vol"><thead><tr><th>المتطوّع/ة</th><th>تواصل</th><th>الوضع والفريق</th><th>ملاحظة</th></tr></thead>
          <tbody>${all.map(row).join("")}</tbody></table></div>` : `<p class="muted empty">لا يوجد متطوّعون بعد. بعد تشغيل سكربت الاستمارة تظهر الإجابات هنا.</p>`}
        <dialog id="volView" class="spk-view"></dialog>
        <div class="vol-who">
          <h3>👁️ من يرى هذه الصفحة</h3>
          <p class="hint">مديرو سند، ومنسّقو الفرق المذكورون هنا. يرون كل المتطوّعين وتفاصيلهم، ويستطيعون تغيير الوضع والفريق والملاحظة وإرسال رسالة. الحذف للمديرين فقط. ${S.admin ? "يدخلون إلى صفحة الإدارة بالبريد المكتوب هنا." : ""}</p>
          ${vt && vt.error ? (S.admin ? `<p class="err">قائمة منسّقي الفرق غير موجودة بعد: شغّلوا الملف 2026-12-volunteers-team.sql في Supabase.</p>` : "") : `<ul class="msgs">${viewers.map((m) => `<li>${m.name ? esc(m.name) + " · " : ""}<span dir="ltr" class="muted">${esc(m.email)}</span>${S.admin ? ` <button class="link" data-del-viewer="${esc(m.email)}">إزالة</button>` : ""}</li>`).join("") || `<li class="muted">لا أحد بعد غير المديرين.</li>`}</ul>
          ${S.admin ? `<div class="bar"><input id="volFind" type="search" placeholder="🔎 ابحثوا بالاسم في دليل الأعضاء…" aria-label="بحث في الدليل" autocomplete="off"></div><ul id="volFound" class="msgs vol-found"></ul>
          <form id="volAdd" class="bar"><input id="volAddMail" type="email" dir="ltr" placeholder="email@example.com" required aria-label="البريد"><input id="volAddName" placeholder="الاسم والفريق (مثلًا: جنان، المجتمعات المحلية)" aria-label="الاسم"><button class="btn" type="submit">إضافة</button></form>` : ""}`}
        </div>
      </section>`;
    const filter = () => {
      const q = box.querySelector("#volSearch").value.trim(), st = box.querySelector("#volStatus").value, pk = box.querySelector("#volPick").value;
      box.querySelectorAll("tbody tr[data-id]").forEach((tr) => {
        const x = byId.get(tr.dataset.id);
        tr.hidden = (q && ![x.name, x.institution, x.field].some((v) => String(v || "").includes(q))) || (st && x.status !== st) || (pk && !picks(x).includes(pk));
      });
    };
    ["volSearch", "volStatus", "volPick"].forEach((id) => box.querySelector("#" + id).addEventListener(id === "volSearch" ? "input" : "change", filter));
    const save = async (x, patch) => {
      const { error } = await sb.from("volunteer_requests").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", x.id);
      if (error) { toast(errText(error), true); return; }
      Object.assign(x, patch); toast("حُفظ.");
    };
    box.querySelectorAll("[data-del-viewer]").forEach((b) => b.addEventListener("click", async () => {
      const { error } = await sb.from("volunteer_team").delete().eq("email", b.dataset.delViewer);
      if (error) toast(errText(error), true); else drawVolunteers(box);
    }));
    // search the member directory by name; a click fills the email and name below
    const vf = box.querySelector("#volFind");
    if (vf) {
      let timer = null;
      vf.addEventListener("input", () => {
        clearTimeout(timer);
        timer = setTimeout(async () => {
          const q = vf.value.trim(), out = box.querySelector("#volFound");
          if (q.length < 2) { out.innerHTML = ""; return; }
          const { data, error } = await sb.rpc("admin_find_people", { q });
          if (vf.value.trim() !== q) return;
          if (error) { out.innerHTML = `<li class="err">${esc(/admin_find_people/.test(error.message || "") ? "البحث غير متاح بعد: شغّلوا الملف 2026-12-volunteers-team.sql من جديد." : errText(error))}</li>`; return; }
          const have = new Set(viewers.map((m) => m.email));
          out.innerHTML = (data || []).map((p) => `<li><button type="button" class="link" data-pick="${esc(p.email)}" data-name="${esc(p.name || "")}">${esc(p.name || "—")}</button> <small class="muted">${esc(p.university || "")}</small> <span dir="ltr" class="muted">${esc(p.email)}</span>${have.has(p.email) ? ` <small class="ok">✓ موجود/ة</small>` : ""}</li>`).join("") || `<li class="muted">لا أحد بهذا الاسم في الدليل. اكتبوا البريد بأنفسكم أدناه.</li>`;
          out.querySelectorAll("[data-pick]").forEach((b) => b.addEventListener("click", () => {
            box.querySelector("#volAddMail").value = b.dataset.pick;
            box.querySelector("#volAddName").value = b.dataset.name ? b.dataset.name + "، " : "";
            box.querySelector("#volAddName").focus();
            out.innerHTML = ""; vf.value = "";
          }));
        }, 250);
      });
    }
    const va = box.querySelector("#volAdd");
    if (va) va.addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = box.querySelector("#volAddMail").value.trim().toLowerCase(), name = box.querySelector("#volAddName").value.trim() || null;
      if (!isEmail(email)) { toast("اكتبوا بريدًا صحيحًا.", true); return; }
      const { error } = await sb.from("volunteer_team").upsert({ email, name });
      if (error) toast(errText(error), true); else drawVolunteers(box);
    });
    box.querySelector("#volText").addEventListener("input", (e) => { text = e.target.value; try { localStorage.setItem(VOL_TEXT_KEY, text); } catch (err) { /* ignore */ } });
    box.querySelectorAll("tbody tr[data-id]").forEach((tr) => {
      const x = byId.get(tr.dataset.id);
      const a = tr.querySelector(".vol-wa");
      // the personalised text is put in at click time (so edits to the text count), then "sent" is saved
      if (a) a.addEventListener("click", () => {
        a.href = `https://wa.me/${waNumber(x.phone)}?text=${encodeURIComponent(message(x))}`;
        const at = new Date().toISOString();
        sb.from("volunteer_requests").update({ messaged_at: at }).eq("id", x.id).then(({ error }) => {
          if (error) return toast(errText(error), true);
          x.messaged_at = at;
          if (!tr.querySelector(".contact .ok")) a.parentElement.insertAdjacentHTML("beforeend", `<br><small class="ok">أُرسلت الآن</small>`);
        });
      });
      const del = tr.querySelector(".vol-del");
      if (del) del.addEventListener("click", async () => {
        if (!confirm(`حذف «${x.name || "هذا الطلب"}» من قائمة المتطوّعين؟ لا يمكن التراجع.\n(الإجابة تبقى في نموذج Google: احذفوها هناك أيضًا إن لزم.)`)) return;
        const { error } = await sb.from("volunteer_requests").delete().eq("id", x.id);
        if (error) { toast(errText(error), true); return; }
        toast("حُذف.");
        drawVolunteers(box);
      });
      // one volunteer in full: the main answers in the form's order, then anything else they answered
      tr.querySelector(".vol-open").addEventListener("click", () => {
        const dlg = box.querySelector("#volView");
        const main = [["الاسم الكامل", x.name], ["البريد الإلكتروني", x.email], ["رقم الهاتف", x.phone], ["المؤسسة", x.institution], ["المستوى الأكاديمي", x.level],
          ["السنة في اللقب", x.year], ["التخصص", x.field], ["المجالات التي اختارها/تها", picks(x).join("، ")], ["لماذا", x.why], ["خبرات ومهارات", x.skills],
          ["ساعات في الأسبوع", x.hours], ["مسؤولية فريق", x.lead], ["ملاحظات منه/ا", x.notes]].filter(([, v]) => v);
        const shown = new Set(main.map(([, v]) => String(v).trim()).concat([String(x.teams || "").trim()]));
        const rest = Object.entries(x.answers || {}).filter(([, v]) => v && !shown.has(String(v).trim()));
        const wa = waNumber(x.phone);
        dlg.innerHTML = `<div class="spk-head"><h3>${esc(x.name || "—")}</h3><button type="button" class="link spk-close" aria-label="إغلاق">✕</button></div>
          <p><span class="vol-chip">${esc(VOL_STATUS[x.status] || "")}</span>${x.team ? ` <span class="vol-chip">${esc(x.team)}</span>` : ""} <small class="muted">${esc(new Date(x.created_at).toLocaleString("ar-PS-u-nu-latn", { timeZone: "Asia/Jerusalem", dateStyle: "medium", timeStyle: "short" }))}</small></p>
          <p class="bar">${wa ? `<a class="btn small wa-btn" href="https://wa.me/${wa}?text=${encodeURIComponent(message(x))}" target="_blank" rel="noopener">💬 واتساب</a> ` : ""}${x.email ? `<a class="btn small" href="mailto:${esc(x.email)}">✉️ بريد</a>` : ""}</p>
          <dl class="spk-answers">${main.concat(rest).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
          ${x.admin_note ? `<div class="spk-admin"><strong>ملاحظة الفريق</strong><p>${esc(x.admin_note)}</p></div>` : ""}
          <p class="bar"><button type="button" class="btn spk-close">إغلاق</button></p>`;
        dlg.querySelectorAll(".spk-close").forEach((b) => b.addEventListener("click", () => dlg.close()));
        dlg.onclick = (e) => { if (e.target === dlg) dlg.close(); };
        dlg.showModal();
      });
      tr.querySelector(".vol-roster").addEventListener("click", () => {
        const teams = [...new Set([x.team, ...picks(x)].map((t) => ROSTER_FROM_VOL[t]).filter(Boolean))];
        S.rosterPrefill = { name_ar: x.name || "", email: x.email || null, phone: x.phone || null, university: x.institution || null, teams: x.team && ROSTER_FROM_VOL[x.team] ? [ROSTER_FROM_VOL[x.team]] : teams, request_id: x.id };
        S.tab = "roster"; history.replaceState(null, "", "#roster"); draw();
      });
      tr.querySelector(".vol-status").addEventListener("change", (e) => save(x, { status: e.target.value }));
      tr.querySelector(".vol-team").addEventListener("change", (e) => save(x, { team: e.target.value || null }));
      tr.querySelector(".vol-note").addEventListener("change", (e) => save(x, { admin_note: e.target.value.trim() || null }));
    });
  }

  // ---------------------------------------------------------------------------
  // «👥 الفريق» (admins + team coordinators): the people who volunteer now (public.volunteers,
  // 2026-12-volunteer-roster.sql). A person can be in several teams, and coordinate some of them.
  // ---------------------------------------------------------------------------
  const ROSTER_TEAMS = [["meetups", "المجتمعات المحلية"], ["social", "التواصل الاجتماعي"], ["mentorship", "الإرشاد والتوجيه الأكاديمي والمهني"],
    ["networking", "ملتقيات سند"], ["postdocs", "مجتمع باحثي ما بعد الدكتوراه العرب"], ["partnerships", "الشراكات والتعاون"],
    ["website", "موقع سند"], ["opportunities", "فرص ومنح"], ["other", "متطوّعون آخرون"]];
  const rosterTeam = (id) => (ROSTER_TEAMS.find(([k]) => k === id) || [id, id])[1];
  // a volunteer request's team names (VOL_TEAMS / the form's choices) -> roster team ids
  const ROSTER_FROM_VOL = { "المجتمعات المحلية": "meetups", "التواصل الاجتماعي": "social", "الإرشاد والتوجيه الأكاديمي والمهني": "mentorship",
    "ملتقيات سند (Meetups)": "networking", "مجتمع باحثي ما بعد الدكتوراه العرب": "postdocs", "الشراكات والتعاون": "partnerships", "موقع سند": "website", "فرص ومنح": "opportunities" };
  async function drawRoster(box) {
    box.innerHTML = `<p class="muted">جارٍ التحميل…</p>`;
    const r = await sb.from("volunteers").select("*").order("created_at").then((x) => x, (e) => ({ error: e }));
    if (S.admin) {
      const st = await sb.from("site_settings").select("value").eq("key", "show_volunteer_badge").maybeSingle().then((x) => x, () => ({}));
      const bv = st && st.data && st.data.value;
      S.badgeShown = bv === true ? "all" : bv === "members" ? "members" : "off";
    }
    if (r.error) { box.innerHTML = `<p class="err">${esc(/volunteers/.test(r.error.message || "") || r.error.code === "42P01" ? "جدول الفريق غير موجود بعد: شغّلوا الملف 2026-12-volunteer-roster.sql في Supabase." : errText(r.error))}</p>`; return; }
    const all = r.data || [], byId = new Map(all.map((x) => [x.id, x]));
    const active = all.filter((x) => x.active);
    const inTeam = (id) => active.filter((x) => (x.teams || []).includes(id));
    const multi = active.filter((x) => (x.teams || []).length > 1).length;
    const row = (x) => {
      const wa = waNumber(x.phone);
      return `<tr data-id="${esc(x.id)}"${x.active ? "" : ` class="muted"`}>
        <td><strong>${esc(x.name_ar)}</strong>${x.name_en ? ` <small class="muted" dir="ltr">${esc(x.name_en)}</small>` : ""}${x.active ? "" : ` <span class="vol-chip">⏸️ غير فعّال/ة</span>`}
          <br><small class="muted">${esc([x.university, x.role].filter(Boolean).join(" · "))}</small></td>
        <td>${(x.teams || []).map((t) => `<span class="vol-chip">${(x.lead_of || []).includes(t) ? "⭐ " : ""}${esc(rosterTeam(t))}</span>`).join(" ") || `<small class="muted">بلا فريق</small>`}</td>
        <td class="contact">${wa ? `<a class="btn small wa-btn" href="https://wa.me/${wa}" target="_blank" rel="noopener">💬</a> ` : ""}${x.email ? `<a href="mailto:${esc(x.email)}" title="${esc(x.email)}">✉️</a> ` : ""}${x.link ? `<a href="${esc(x.link)}" target="_blank" rel="noopener" title="${esc(x.link)}">🔗</a>` : ""}</td>
        <td><button type="button" class="btn small ro-edit">تعديل</button></td>
      </tr>`;
    };
    box.innerHTML = `
      <section class="card">
        <div class="bar"><h2>👥 فريق المتطوّعين</h2><button type="button" class="btn" id="roAdd">+ إضافة متطوّع/ة</button></div>
        <div class="kpis">
          <div class="kpi"><strong>${active.length}</strong><span>متطوّعون فعّالون</span><small>${all.length - active.length} غير فعّالين</small></div>
          <div class="kpi"><strong>${ROSTER_TEAMS.filter(([k]) => inTeam(k).length).length}</strong><span>فرق فيها متطوّعون</span></div>
          <div class="kpi"><strong>${multi}</strong><span>في أكثر من فريق</span></div>
        </div>
        <p class="hint">كل متطوّع/ة يمكن أن يكون في أكثر من فريق، و⭐ تعني منسّق/ة الفريق. التغييرات تُحفظ في قاعدة البيانات، ولا تغيّر صفحة الفريق في الموقع.</p>
        ${S.admin ? `<p class="bar"><button type="button" class="btn small" id="roBadge">🙋 تحديث شارة «متطوّع/ة في سند»</button>
          <small class="muted">تُعطى الشارة لكل متطوّع/ة فعّال/ة هنا مربوط/ة بحساب أو ببطاقة أساسية في دليل الأعضاء، وتُزال ممن ليسوا في الفريق.</small></p>
          <div class="f"><label for="roBadgeShow">من يرى الشارة في دليل الأعضاء؟</label>
            <select id="roBadgeShow">${[["off", "🙈 لا أحد (مخفية)"], ["members", "👥 أعضاء سند فقط"], ["all", "🌍 الجميع"]].map(([k, l]) => `<option value="${k}"${S.badgeShown === k ? " selected" : ""}>${l}</option>`).join("")}</select></div><div id="roBadgeOut"></div>` : ""}
        <div class="bar filters">
          <input id="roSearch" type="search" placeholder="بحث بالاسم أو الجامعة" aria-label="بحث">
          <select id="roTeam" aria-label="الفريق"><option value="">كل الفرق</option>${ROSTER_TEAMS.map(([k, l]) => `<option value="${k}">${esc(l)} (${inTeam(k).length})</option>`).join("")}<option value="-">بلا فريق</option></select>
          <label class="check"><input type="checkbox" id="roOld"> إظهار غير الفعّالين</label>
        </div>
        ${all.length ? `<div class="table-wrap"><table class="people vol"><thead><tr><th>المتطوّع/ة</th><th>الفرق</th><th>تواصل</th><th></th></tr></thead>
          <tbody>${all.map(row).join("")}</tbody></table></div>` : `<p class="muted empty">لا يوجد متطوّعون بعد. أضيفوا أول متطوّع/ة.</p>`}
        <dialog id="roView" class="spk-view"></dialog>
      </section>`;
    const filter = () => {
      const q = box.querySelector("#roSearch").value.trim().toLowerCase(), tm = box.querySelector("#roTeam").value, old = box.querySelector("#roOld").checked;
      box.querySelectorAll("tbody tr[data-id]").forEach((tr) => {
        const x = byId.get(tr.dataset.id), ts = x.teams || [];
        tr.hidden = (!old && !x.active) || (q && ![x.name_ar, x.name_en, x.university].some((v) => String(v || "").toLowerCase().includes(q)))
          || (tm === "-" ? ts.length > 0 : tm && !ts.includes(tm));
      });
    };
    box.querySelector("#roSearch").addEventListener("input", filter);
    box.querySelector("#roTeam").addEventListener("change", filter);
    box.querySelector("#roOld").addEventListener("change", filter);
    filter();
    box.querySelector("#roAdd").addEventListener("click", () => rosterForm(box, null));
    const rb = box.querySelector("#roBadge");
    if (rb) rb.addEventListener("click", () => rosterBadges(box, active));
    const rs = box.querySelector("#roBadgeShow");
    if (rs) rs.addEventListener("change", async () => {
      const value = { off: false, members: "members", all: true }[rs.value];
      const { error } = await sb.from("site_settings").upsert({ key: "show_volunteer_badge", value, updated_at: new Date().toISOString() });
      if (error) { rs.value = S.badgeShown; return toast(/site_settings/.test(error.message || "") ? "شغّلوا ملف 2026-12-volunteer-roster.sql من جديد في Supabase." : errText(error), true); }
      S.badgeShown = rs.value;
      toast({ off: "الشارة مخفية في الدليل.", members: "الشارة تظهر لأعضاء سند فقط.", all: "الشارة تظهر للجميع." }[rs.value]);
    });
    box.querySelectorAll("tbody tr[data-id]").forEach((tr) => tr.querySelector(".ro-edit").addEventListener("click", () => rosterForm(box, byId.get(tr.dataset.id))));
    // «➕ للفريق» on a volunteer request opens the form already filled
    if (S.rosterPrefill) { const p = S.rosterPrefill; S.rosterPrefill = null; rosterForm(box, null, p); }
  }

  // «🙋 تحديث الشارة» (admins): the directory badge follows the team list. Profiles are matched by name
  // (Arabic or English, ignoring hamza/taa marbuta/spaces), since a profile has no email to match on.
  async function rosterBadges(box, active) {
    const out = box.querySelector("#roBadgeOut");
    out.innerHTML = `<p class="muted">جارٍ الفحص…</p>`;
    const emails = [...new Set(active.map((v) => v.email).filter(Boolean))];
    const [r, m, c] = await Promise.all([
      allRows(() => sb.from("profiles").select("id, name_ar, name_en, badges").eq("approved", true)),
      emails.length ? sb.rpc("admin_profiles_by_email", { emails }) : Promise.resolve({ data: [] }),
      // basic cards (people who haven't saved «ملفي» yet): the badge goes inside the card, and the directory shows it
      allRows(() => sb.from("member_cards").select("email, card")),
    ]);
    const bad0 = r.error || m.error || c.error;
    if (bad0) { out.innerHTML = `<p class="err">${esc(/admin_profiles_by_email/.test(bad0.message || "") ? "شغّلوا ملف 2026-12-volunteer-roster.sql من جديد في Supabase." : errText(bad0))}</p>`; return; }
    const profs = r.data || [], cards = c.data || [], byMail = new Map((m.data || []).map((x) => [x.email, x.profile_id]));
    const cardMail = new Set(cards.map((x) => x.email));
    const want = new Set(), wantCard = new Set(), missing = [];
    active.forEach((v) => {
      const id = v.email && byMail.get(v.email);
      if (id) want.add(id); else if (v.email && cardMail.has(v.email)) wantCard.add(v.email); else missing.push(v);
    });
    const has = (x) => (x.badges || []).includes("volunteer");
    const add = profs.filter((p) => want.has(p.id) && !has(p)), del = profs.filter((p) => !want.has(p.id) && has(p));
    const addC = cards.filter((x) => wantCard.has(x.email) && !has(x.card || {})), delC = cards.filter((x) => !wantCard.has(x.email) && has(x.card || {}));
    const nm = (p) => esc(p.name_ar || p.name_en || "—");
    const list = (a) => a.map(nm).join("، ");
    const listC = (a) => a.map((x) => nm(x.card || {})).join("، ");
    const total = want.size + wantCard.size;
    const miss = () => (missing.length ? `<p class="hint">غير مربوطين بحساب أو بطاقة في الدليل (${missing.length}). اضغطوا على الاسم لربطه:</p>
      <p>${missing.map((v) => `<button type="button" class="link" data-ro-link="${esc(v.id)}">${esc(v.name_ar)}</button>`).join("، ")}</p>` : "");
    const wire = () => out.querySelectorAll("[data-ro-link]").forEach((b) => b.addEventListener("click", () => rosterForm(box, active.find((v) => v.id === b.dataset.roLink))));
    const nAdd = add.length + addC.length, nDel = del.length + delC.length;
    if (!nAdd && !nDel) { out.innerHTML = `<p class="ok">الشارة محدّثة: ${total} (${want.size} ملفًا، ${wantCard.size} بطاقة أساسية).</p>${miss()}`; wire(); return; }
    if (!confirm(`ستُضاف الشارة لـ ${nAdd} وتُزال من ${nDel}. متابعة؟`)) { out.innerHTML = miss(); wire(); return; }
    let bad = 0;
    for (const p of add.concat(del)) {
      const b = new Set(p.badges || []);
      if (want.has(p.id)) b.add("volunteer"); else b.delete("volunteer");
      const { error } = await sb.from("profiles").update({ badges: [...b] }).eq("id", p.id);
      if (error) bad++;
    }
    for (const x of addC.concat(delC)) {
      const card = { ...(x.card || {}) }, b = new Set(card.badges || []);
      if (wantCard.has(x.email)) b.add("volunteer"); else b.delete("volunteer");
      card.badges = [...b];
      const { error } = await sb.from("member_cards").update({ card }).eq("email", x.email);
      if (error) bad++;
    }
    out.innerHTML = `<p class="${bad ? "err" : "ok"}">${nAdd ? "أُضيفت لـ: " + [list(add), listC(addC)].filter(Boolean).join("، ") + ". " : ""}${nDel ? "أُزيلت من: " + [list(del), listC(delC)].filter(Boolean).join("، ") + ". " : ""}${bad ? bad + " لم تُحفظ." : ""}</p>${miss()}`;
    wire();
  }

  function rosterForm(box, x, prefill) {
    const v = x || Object.assign({ name_ar: "", teams: [], lead_of: [], active: true }, prefill || {});
    const dlg = box.querySelector("#roView");
    const val = (k) => esc(v[k] || "");
    dlg.innerHTML = `<form class="form" id="roForm">
      <div class="spk-head"><h3>${x ? "تعديل: " + esc(x.name_ar) : "متطوّع/ة جديد/ة"}</h3><button type="button" class="link spk-close" aria-label="إغلاق">✕</button></div>
      ${S.admin ? `<div class="f"><label for="roFind">🔎 ابحثوا عن الحساب في دليل الأعضاء${x ? "" : " (أولًا)"}</label>
        <input id="roFind" type="search" placeholder="ابحثوا بالاسم أو البريد…" autocomplete="off" value="${esc(v.email ? "" : v.name_ar || "")}"><ul class="msgs vol-found" id="roFound"></ul>
        <p class="hint">اختيار الحساب يملأ الخانات الفارغة (الاسم، الجامعة، البريد)، وبالبريد تُعطى الشارة. تفاصيل الفريق هنا منفصلة عن ملف الحساب: كل الخانات قابلة للتعديل دائمًا، والتعديل هنا لا يغيّر ملفه/ا في الدليل.</p></div>` : ""}
      <div class="grid">
        <div class="f"><label for="roNameAr">الاسم بالعربية *</label><input id="roNameAr" required maxlength="120" value="${val("name_ar")}"></div>
        <div class="f"><label for="roNameEn">الاسم بالإنجليزية</label><input id="roNameEn" dir="ltr" maxlength="120" value="${val("name_en")}"></div>
        <div class="f"><label for="roUni">الجامعة / المؤسسة</label><input id="roUni" maxlength="200" value="${val("university")}"></div>
        <div class="f"><label for="roRole">الدور (اختياري)</label><input id="roRole" maxlength="120" placeholder="مثلًا: مسؤولة المحتوى" value="${val("role")}"></div>
        <div class="f"><label for="roMail">البريد (بريد الحساب في الدليل)</label><input id="roMail" type="email" dir="ltr" maxlength="200" value="${val("email")}"></div>
        <div class="f"><label for="roPhone">الهاتف</label><input id="roPhone" dir="ltr" maxlength="40" value="${val("phone")}"></div>
        <div class="f"><label for="roLink">رابط (LinkedIn أو موقع)</label><input id="roLink" dir="ltr" maxlength="500" placeholder="https://" value="${val("link")}"></div>
      </div>
      <div class="f"><label>الفرق (يمكن اختيار أكثر من فريق)</label>
        <div class="ro-teams">${ROSTER_TEAMS.concat((v.teams || []).filter((t) => !ROSTER_TEAMS.some(([k]) => k === t)).map((t) => [t, t])).map(([k, l]) => `<div class="ro-team">
          <label class="check"><input type="checkbox" name="team" value="${esc(k)}"${(v.teams || []).includes(k) ? " checked" : ""}> ${esc(l)}</label>
          <label class="check ro-lead"><input type="checkbox" name="lead" value="${esc(k)}"${(v.lead_of || []).includes(k) ? " checked" : ""}> ⭐ منسّق/ة</label></div>`).join("")}</div></div>
      <div class="f"><label for="roNote">ملاحظة (للفريق فقط)</label><textarea id="roNote" rows="2" maxlength="2000">${val("note")}</textarea></div>
      <label class="check"><input type="checkbox" id="roActive"${v.active ? " checked" : ""}> فعّال/ة الآن</label>
      <p class="err" id="roErr"></p>
      <p class="bar"><button class="btn" type="submit">حفظ</button><button type="button" class="link spk-close">إلغاء</button>
        ${x && S.admin ? `<button type="button" class="link danger" id="roDel">🗑️ حذف</button>` : ""}</p>
    </form>`;
    const form = dlg.querySelector("#roForm");
    // ⭐ only for a team that is ticked; ticking ⭐ ticks the team
    const sync = () => form.querySelectorAll(".ro-team").forEach((d) => { const t = d.querySelector("[name=team]"), l = d.querySelector("[name=lead]"); l.disabled = !t.checked; if (!t.checked) l.checked = false; });
    form.querySelectorAll("[name=team]").forEach((c) => c.addEventListener("change", sync));
    const rf = form.querySelector("#roFind");
    if (rf) {
      let timer = null;
      const look = () => {
        clearTimeout(timer);
        timer = setTimeout(async () => {
          const q = rf.value.trim(), o = form.querySelector("#roFound");
          if (q.length < 2) { o.innerHTML = ""; return; }
          const { data, error } = await sb.rpc("admin_find_accounts", { q });
          if (rf.value.trim() !== q) return;
          if (error) { o.innerHTML = `<li class="err">${esc(/admin_find_accounts/.test(error.message || "") ? "شغّلوا ملف 2026-12-volunteer-roster.sql من جديد في Supabase." : errText(error))}</li>`; return; }
          const cur = form.querySelector("#roMail").value.trim().toLowerCase();
          o.innerHTML = (data || []).map((p) => `<li><button type="button" class="link" data-pick="${esc(p.email)}" data-uni="${esc(p.university || "")}" data-ar="${esc(p.name_ar || "")}" data-en="${esc(p.name_en || "")}">${esc(p.name_ar || p.name_en || "—")}</button> <small class="muted">${esc(p.university || "")}</small> <span dir="ltr" class="muted">${esc(p.email)}</span>${p.email === cur ? ` <small class="ok">✓ مربوط/ة</small>` : ""}</li>`).join("") || `<li class="muted">لا أحد بهذا الاسم في الدليل. اكتبوا التفاصيل بأنفسكم أدناه.</li>`;
          o.querySelectorAll("[data-pick]").forEach((b) => b.addEventListener("click", () => {
            form.querySelector("#roMail").value = b.dataset.pick;
            // only an EMPTY box is filled from the account; everything stays editable here
            [["#roUni", b.dataset.uni], ["#roNameAr", b.dataset.ar], ["#roNameEn", b.dataset.en]].forEach(([sel, val]) => { const el = form.querySelector(sel); if (!el.value.trim() && val) el.value = val; });
            o.innerHTML = ""; rf.value = ""; toast("رُبط الحساب. اضغطوا «حفظ».");
          }));
        }, 250);
      };
      rf.addEventListener("input", look);
      if (rf.value) look();
    }
    sync();
    dlg.querySelectorAll(".spk-close").forEach((b) => b.addEventListener("click", () => dlg.close()));
    dlg.onclick = (e) => { if (e.target === dlg) dlg.close(); };
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const g = (id) => form.querySelector("#" + id).value.trim();
      const err = form.querySelector("#roErr");
      const email = g("roMail").toLowerCase(), link = g("roLink");
      if (email && !isEmail(email)) return (err.textContent = "البريد غير صحيح.");
      if (link && !/^https:\/\//.test(link)) return (err.textContent = "الرابط يجب أن يبدأ بـ https://");
      const teams = [...form.querySelectorAll("[name=team]:checked")].map((c) => c.value);
      const row = { name_ar: g("roNameAr"), name_en: g("roNameEn") || null, university: g("roUni") || null, role: g("roRole") || null,
        email: email || null, phone: g("roPhone") || null, link: link || null, note: g("roNote") || null, active: form.querySelector("#roActive").checked,
        teams, lead_of: [...form.querySelectorAll("[name=lead]:checked")].map((c) => c.value).filter((t) => teams.includes(t)) };
      if (!row.name_ar) return (err.textContent = "اكتبوا الاسم بالعربية.");
      if (!x && v.request_id) row.request_id = v.request_id;
      const q = x ? sb.from("volunteers").update({ ...row, updated_at: new Date().toISOString() }).eq("id", x.id) : sb.from("volunteers").insert(row);
      const { error } = await q;
      if (error) return (err.textContent = errText(error));
      dlg.close(); toast("حُفظ."); drawRoster(box);
    });
    const del = form.querySelector("#roDel");
    if (del) del.addEventListener("click", async () => {
      if (!confirm(`حذف «${x.name_ar}» من الفريق نهائيًا؟ لا يمكن التراجع.\n(لإخفائه/ا فقط: أزيلوا «فعّال/ة الآن».)`)) return;
      const { error } = await sb.from("volunteers").delete().eq("id", x.id);
      if (error) return toast(errText(error), true);
      dlg.close(); toast("حُذف."); drawRoster(box);
    });
    dlg.showModal();
    if (!x && form.querySelector("#roFind")) form.querySelector("#roFind").focus();
  }

  // ---------------------------------------------------------------------------
  // «🎤 الترشيحات» (admins): the speaker nomination form's answers (public.speaker_nominations, filled by the form's
  // Apps Script SpeakersForm.gs). A list; «فتح» shows every answer of one nomination, with its status and note.
  // ---------------------------------------------------------------------------
  // «👁️ من يرى هذه الصفحة» for a tab whose extra viewers are in public.page_viewers (page = its name):
  // the list; for admins also «إزالة», a search of the member directory by name, and adding by email
  async function viewersBlock(page, what) {
    const vt = await sb.from("page_viewers").select("*").eq("page", page).order("added_at").then((x) => x, () => ({ error: {} }));
    const viewers = (vt && vt.data) || [];
    const html = `<div class="vol-who">
      <h3>👁️ من يرى هذه الصفحة</h3>
      <p class="hint">مديرو سند، والأشخاص المذكورون هنا. ${esc(what)} الحذف للمديرين فقط. ${S.admin ? "يدخلون إلى صفحة الإدارة بالبريد الذي سجّلوا به في الموقع." : ""}</p>
      ${vt.error ? (S.admin ? `<p class="err">قائمة من يرى الصفحة غير موجودة بعد: شغّلوا الملف 2026-12-page-viewers.sql في Supabase.</p>` : "") : `<ul class="msgs">${viewers.map((m) => `<li>${m.name ? esc(m.name) + " · " : ""}<span dir="ltr" class="muted">${esc(m.email)}</span>${S.admin ? ` <button class="link" data-del-viewer="${esc(m.email)}">إزالة</button>` : ""}</li>`).join("") || `<li class="muted">لا أحد بعد غير المديرين.</li>`}</ul>
      ${S.admin ? `<div class="bar"><input class="pv-find" type="search" placeholder="🔎 ابحثوا بالاسم في دليل الأعضاء…" aria-label="بحث في الدليل" autocomplete="off"></div><ul class="msgs vol-found pv-found"></ul>
      <form class="bar pv-add"><input class="pv-mail" type="email" dir="ltr" placeholder="email@example.com" required aria-label="البريد"><input class="pv-name" placeholder="الاسم والفريق" aria-label="الاسم"><button class="btn" type="submit">إضافة</button></form>` : ""}`}
    </div>`;
    // after the block is in the page: wire it (redraw = draw the tab again)
    const wire = (root, redraw) => {
      root.querySelectorAll("[data-del-viewer]").forEach((b) => b.addEventListener("click", async () => {
        const { error } = await sb.from("page_viewers").delete().eq("page", page).eq("email", b.dataset.delViewer);
        if (error) toast(errText(error), true); else redraw();
      }));
      const vf = root.querySelector(".pv-find");
      if (vf) {
        let timer = null;
        vf.addEventListener("input", () => {
          clearTimeout(timer);
          timer = setTimeout(async () => {
            const q = vf.value.trim(), out = root.querySelector(".pv-found");
            if (q.length < 2) { out.innerHTML = ""; return; }
            const { data, error } = await sb.rpc("admin_find_people", { q });
            if (vf.value.trim() !== q) return;
            if (error) { out.innerHTML = `<li class="err">${esc(errText(error))}</li>`; return; }
            const have = new Set(viewers.map((m) => m.email));
            out.innerHTML = (data || []).map((p) => `<li><button type="button" class="link" data-pick="${esc(p.email)}" data-name="${esc(p.name || "")}">${esc(p.name || "—")}</button> <small class="muted">${esc(p.university || "")}</small> <span dir="ltr" class="muted">${esc(p.email)}</span>${have.has(p.email) ? ` <small class="ok">✓ موجود/ة</small>` : ""}</li>`).join("") || `<li class="muted">لا أحد بهذا الاسم في الدليل. اكتبوا البريد بأنفسكم أدناه.</li>`;
            out.querySelectorAll("[data-pick]").forEach((b) => b.addEventListener("click", () => {
              root.querySelector(".pv-mail").value = b.dataset.pick;
              root.querySelector(".pv-name").value = b.dataset.name ? b.dataset.name + "، " : "";
              root.querySelector(".pv-name").focus();
              out.innerHTML = ""; vf.value = "";
            }));
          }, 250);
        });
      }
      const fa = root.querySelector(".pv-add");
      if (fa) fa.addEventListener("submit", async (e) => {
        e.preventDefault();
        const email = root.querySelector(".pv-mail").value.trim().toLowerCase(), name = root.querySelector(".pv-name").value.trim() || null;
        if (!isEmail(email)) { toast("اكتبوا بريدًا صحيحًا.", true); return; }
        const { error } = await sb.from("page_viewers").upsert({ page, email, name });
        if (error) toast(errText(error), true); else redraw();
      });
    };
    return { html, wire };
  }

  const SPK_STATUS = { new: "🆕 جديد", contacted: "💬 تواصلنا", scheduled: "📅 تحدّد موعد", done: "✅ قدّم/ت", later: "⏸️ لاحقًا", no: "❌ لا يناسب" };
  async function drawSpeakers(box) {
    box.innerHTML = `<p class="muted">جارٍ التحميل…</p>`;
    const [r, who] = await Promise.all([
      allRows(() => sb.from("speaker_nominations").select("*").order("created_at", { ascending: false })),
      viewersBlock("speakers", "يرون كل الترشيحات وتفاصيلها، ويستطيعون تغيير الوضع والملاحظة."),
    ]);
    if (r.error) { box.innerHTML = `<p class="err">${esc(/speaker_nominations/.test(r.error.message || "") || r.error.code === "42P01" ? "جدول الترشيحات غير موجود بعد: شغّلوا الملف 2026-12-speakers.sql في Supabase." : errText(r.error))}</p>`; return; }
    const all = r.data || [], byId = new Map(all.map((x) => [x.id, x]));
    const count = (st) => all.filter((x) => x.status === st).length;
    const when = (d) => new Date(d).toLocaleDateString("ar-PS-u-nu-latn", { day: "numeric", month: "numeric", year: "2-digit", timeZone: "Asia/Jerusalem" });
    const kindChip = (x) => x.kind === "other" ? `<span class="vol-chip spk-other">رشّحه/ا ${esc(x.nominator || "شخص آخر")}</span>` : `<span class="vol-chip">ترشيح ذاتي</span>`;
    const statusSel = (x) => `<select class="spk-status" aria-label="الوضع">${Object.entries(SPK_STATUS).map(([k, l]) => `<option value="${k}"${x.status === k ? " selected" : ""}>${l}</option>`).join("")}</select>`;
    const contact = (x) => { const wa = waNumber(x.phone); return `${wa ? `<a class="btn small wa-btn" href="https://wa.me/${wa}" target="_blank" rel="noopener">💬 واتساب</a> ` : ""}${x.email ? `<a class="btn small" href="mailto:${esc(x.email)}">✉️ بريد</a>` : ""}`; };
    const row = (x) => `<tr data-id="${esc(x.id)}">
        <td><button type="button" class="link spk-open"><strong>${esc(x.name || "—")}</strong></button> <small class="muted">${esc(when(x.created_at))}</small>
          <br><small>${kindChip(x)}</small>
          <br><small class="muted">${esc([x.university, x.field].filter(Boolean).join(" · "))}</small></td>
        <td>${esc(x.topic || "")}${x.offer ? `<br><small class="muted">${esc(x.offer)}</small>` : ""}</td>
        <td>${statusSel(x)}${x.admin_note ? `<br><small class="muted">📝 ${esc(x.admin_note)}</small>` : ""}</td>
        <td><button type="button" class="btn small spk-open">فتح</button>${S.admin ? `<br><button type="button" class="link danger spk-del">🗑️ حذف</button>` : ""}</td>
      </tr>`;
    box.innerHTML = `
      <section class="card">
        <h2>🎤 الترشيحات</h2>
        <div class="kpis">
          <div class="kpi"><strong>${all.length}</strong><span>ترشيحًا</span><small>${count("new")} جديدة بانتظار التواصل</small></div>
          <div class="kpi"><strong>${count("scheduled")}</strong><span>تحدّد موعدها</span><small>${count("contacted")} تواصلنا</small></div>
          <div class="kpi"><strong>${count("done")}</strong><span>قدّموا</span><small>${count("later")} لاحقًا · ${count("no")} لا يناسب</small></div>
        </div>
        <p class="hint">الإجابات تصل من استمارة ترشيح المتحدثين (في الموقع أو في Google). اضغطوا «فتح» لرؤية كل التفاصيل، وغيّروا الوضع واكتبوا ملاحظة: كل شيء يُحفظ فورًا.</p>
        <div class="bar filters">
          <input id="spkSearch" type="search" placeholder="بحث بالاسم أو الموضوع أو الجامعة" aria-label="بحث">
          <select id="spkStatus" aria-label="الوضع"><option value="">كل الأوضاع</option>${Object.entries(SPK_STATUS).map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select>
          <select id="spkKind" aria-label="النوع"><option value="">ذاتي وغيره</option><option value="self">ترشيح ذاتي</option><option value="other">ترشيح شخص آخر</option></select>
        </div>
        ${all.length ? `<div class="table-wrap"><table class="people vol"><thead><tr><th>المرشَّح/ة</th><th>الموضوع</th><th>الوضع</th><th></th></tr></thead>
          <tbody>${all.map(row).join("")}</tbody></table></div>` : `<p class="muted empty">لا توجد ترشيحات بعد. بعد تشغيل سكربت الاستمارة تظهر الإجابات هنا.</p>`}
        ${who.html}
      </section>
      <dialog id="spkView" class="spk-view"></dialog>`;
    const filter = () => {
      const q = box.querySelector("#spkSearch").value.trim(), st = box.querySelector("#spkStatus").value, kd = box.querySelector("#spkKind").value;
      box.querySelectorAll("tbody tr[data-id]").forEach((tr) => {
        const x = byId.get(tr.dataset.id);
        tr.hidden = (q && ![x.name, x.topic, x.university, x.field, x.nominator].some((v) => String(v || "").includes(q))) || (st && x.status !== st) || (kd && x.kind !== kd);
      });
    };
    ["spkSearch", "spkStatus", "spkKind"].forEach((id) => box.querySelector("#" + id).addEventListener(id === "spkSearch" ? "input" : "change", filter));
    const save = async (x, patch) => {
      const { error } = await sb.from("speaker_nominations").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", x.id);
      if (error) { toast(errText(error), true); return false; }
      Object.assign(x, patch); toast("حُفظ."); return true;
    };
    who.wire(box, () => drawSpeakers(box));
    const remove = async (x) => {
      if (!confirm(`حذف ترشيح «${x.name || "—"}»؟ لا يمكن التراجع.\n(الإجابة تبقى في نموذج Google.)`)) return;
      const { error } = await sb.from("speaker_nominations").delete().eq("id", x.id);
      if (error) { toast(errText(error), true); return; }
      if (dlg.open) dlg.close();
      toast("حُذف."); drawSpeakers(box);
    };
    const dlg = box.querySelector("#spkView");
    // one nomination in full: every answer as it was written, with its status, note and contact buttons
    const open = (x) => {
      const answers = Array.isArray(x.answers) ? x.answers : [];
      dlg.innerHTML = `<div class="spk-head"><h3>${esc(x.name || "—")}</h3><button type="button" class="link spk-close" aria-label="إغلاق">✕</button></div>
        <p>${kindChip(x)} <small class="muted">${esc(new Date(x.created_at).toLocaleString("ar-PS-u-nu-latn", { timeZone: "Asia/Jerusalem", dateStyle: "medium", timeStyle: "short" }))}</small></p>
        <p class="bar">${contact(x)}</p>
        <dl class="spk-answers">${answers.map((a) => `<dt>${esc(a.q)}</dt><dd>${esc(a.a)}</dd>`).join("") || `<dd class="muted">لا توجد تفاصيل.</dd>`}</dl>
        <div class="spk-admin"><label>الوضع ${statusSel(x)}</label>
          <label>ملاحظة الفريق<textarea class="note spk-note" rows="3" placeholder="مثلًا: تحدّثنا معها، تقدّم في تل أبيب في آذار">${esc(x.admin_note || "")}</textarea></label>
          <p class="bar"><button type="button" class="btn spk-close">إغلاق</button>${S.admin ? ` <button type="button" class="link danger spk-del">🗑️ حذف</button>` : ""}</p></div>`;
      dlg.querySelectorAll(".spk-close").forEach((b) => b.addEventListener("click", () => dlg.close()));
      dlg.querySelector(".spk-status").addEventListener("change", (e) => save(x, { status: e.target.value }).then((ok) => ok && redrawRow(x)));
      dlg.querySelector(".spk-note").addEventListener("change", (e) => save(x, { admin_note: e.target.value.trim() || null }).then((ok) => ok && redrawRow(x)));
      const del = dlg.querySelector(".spk-del");
      if (del) del.addEventListener("click", () => remove(x));
      dlg.showModal();
    };
    dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); }); // a click outside closes it
    const wire = (tr) => {
      const x = byId.get(tr.dataset.id);
      tr.querySelectorAll(".spk-open").forEach((b) => b.addEventListener("click", () => open(x)));
      const del = tr.querySelector(".spk-del");
      if (del) del.addEventListener("click", () => remove(x));
      tr.querySelector(".spk-status").addEventListener("change", (e) => save(x, { status: e.target.value }));
    };
    const redrawRow = (x) => {
      const tr = box.querySelector(`tbody tr[data-id="${x.id}"]`);
      if (!tr) return;
      tr.outerHTML = row(x);
      wire(box.querySelector(`tbody tr[data-id="${x.id}"]`));
    };
    box.querySelectorAll("tbody tr[data-id]").forEach(wire);
  }

  // «🗂️ الفورم القديم» (admins): the people of the old join form (public.old_members, admins only) next to the new
  // join requests, matched by phone number (its last 9 digits), else by email; numbers per university
  // ---------------------------------------------------------------------------
  const OLD_UNIS = ["جامعة تل أبيب", "الجامعة العبرية في القدس", "معهد التخنيون", "معهد وايزمان للعلوم", "جامعة بن غوريون", "جامعة بار إيلان", "جامعة حيفا", "جامعة تل حاي", "جامعة رايخمان", "الجامعة المفتوحة", "كلية أورط براودة للهندسة", "جامعة خارج البلاد"];
  const UNI_ALIAS = { "التخنيون": "معهد التخنيون", "الجامعة العبرية": "الجامعة العبرية في القدس", "كلية تل حاي": "جامعة تل حاي", "جامعة بئر السبع": "جامعة بن غوريون", "جامعة بار ايلان": "جامعة بار إيلان", "خارج البلاد": "جامعة خارج البلاد" };
  const uniOf = (u) => { const v = String(u || "").trim(); const c = UNI_ALIAS[v] || v; return OLD_UNIS.includes(c) ? c : "أخرى"; };
  const phoneKey = (p) => { const d = String(p || "").replace(/\D/g, "").slice(-9); return d.length === 9 ? d : ""; };
  async function drawOldForm(box) {
    box.innerHTML = `<p class="muted">جارٍ التحميل…</p>`;
    const [o, j] = await Promise.all([
      allRows(() => sb.from("old_members").select("*").order("submitted_at", { ascending: false })),
      allRows(() => sb.from("join_requests").select("id, created_at, name, email, phone, institution, level, field").order("created_at", { ascending: false })),
    ]);
    if (o.error) { box.innerHTML = `<p class="err">${esc(/old_members/.test(o.error.message || "") || o.error.code === "42P01" ? "بيانات الفورم القديم لم تُرفع بعد: شغّلوا الملف 2026-12-old-members.sql في Supabase." : errText(o.error))}</p>`; return; }
    if (j.error) { box.innerHTML = `<p class="err">${esc(errText(j.error))}</p>`; return; }
    const old = o.data || [], neu = j.data || [];
    const byPhone = new Map(), byMail = new Map();
    // (newest first: a person who sent the new form twice shows its latest date)
    neu.forEach((x) => {
      const k = phoneKey(x.phone), e = String(x.email || "").trim().toLowerCase();
      if (k && !byPhone.has(k)) byPhone.set(k, x);
      if (e && !byMail.has(e)) byMail.set(e, x);
      x.uni = uniOf(x.institution);
    });
    old.forEach((p) => {
      p.uni = uniOf(p.institution);
      p.match = (phoneKey(p.phone) && byPhone.get(phoneKey(p.phone))) || null;
      p.how = p.match ? "phone" : "";
      if (!p.match) { const m = [p.email, p.email2].map((e) => byMail.get(String(e || "").toLowerCase())).find(Boolean); if (m) { p.match = m; p.how = "email"; } }
    });
    const oldPhones = new Set(old.map((p) => phoneKey(p.phone)).filter(Boolean));
    const oldMails = new Set(old.flatMap((p) => [p.email, p.email2]).filter(Boolean).map((e) => e.toLowerCase()));
    neu.forEach((x) => { const k = phoneKey(x.phone); x.isNew = !(k && oldPhones.has(k)) && !oldMails.has(String(x.email || "").trim().toLowerCase()); });
    // one row per person in the new form (someone who sent it twice counts once: the latest request)
    const seenP = new Set(), people = neu.filter((x) => {
      const ks = [phoneKey(x.phone), String(x.email || "").trim().toLowerCase()].filter(Boolean);
      if (ks.some((k) => seenP.has(k))) return false;
      ks.forEach((k) => seenP.add(k)); return true;
    });
    const fresh = people.filter((x) => x.isNew);

    // numbers per university
    const order = [...OLD_UNIS, "أخرى"];
    const stat = order.map((u) => {
      const sent = old.filter((p) => p.email_sent && p.uni === u), back = sent.filter((p) => p.match);
      const here = people.filter((x) => x.uni === u);
      return { u, sent: sent.length, back: back.length, nw: here.length, was: here.filter((x) => !x.isNew).length, fresh: here.filter((x) => x.isNew).length };
    }).filter((r) => r.sent || r.nw);
    const tot = stat.reduce((a, r) => ({ sent: a.sent + r.sent, back: a.back + r.back, nw: a.nw + r.nw, was: a.was + r.was, fresh: a.fresh + r.fresh }), { sent: 0, back: 0, nw: 0, was: 0, fresh: 0 });
    const pct = (a, b) => (b ? ` <small class="muted">(${Math.round((100 * a) / b)}%)</small>` : "");
    const short = (u) => (u === "أخرى" ? u : shortName(u) || u);
    const uniOpts = stat.map((r) => `<option value="${esc(r.u)}">${esc(short(r.u))}</option>`).join("");

    box.innerHTML = `
      <section class="card">
        <h2>📊 حسب الجامعة</h2>
        <p class="hint">«أُرسل لهم بريد» = من الفورم القديم وفي الشيت «Email Sent» مؤشَّر. «سجّلوا من جديد» = منهم من عبّأ استمارة الانضمام الجديدة (المقارنة برقم الهاتف، وإن لم يتطابق فبالبريد).
          أعمدة الاستمارة الجديدة حسب الجامعة التي كتبوها فيها الآن، وكل شخص مرة واحدة (حتى لو عبّأها مرتين): «من الفورم القديم» كانوا فيه (ولو بجامعة أخرى أو بلا بريد)، و«جدد» لم يكونوا فيه أبدًا. اضغطوا على جامعة لتصفية القوائم تحتها.</p>
        <div class="table-wrap"><table class="people">
          <thead><tr><th>الجامعة</th><th>أُرسل لهم بريد (قديم)</th><th>سجّلوا من جديد</th><th>لم يسجّلوا بعد</th><th>الاستمارة الجديدة (أشخاص)</th><th>منهم من الفورم القديم</th><th>منهم جدد</th></tr></thead>
          <tbody>${stat.map((r) => `<tr class="clickable" data-pick="${esc(r.u)}"><td><strong>${esc(short(r.u))}</strong></td><td>${r.sent}</td><td>${r.back}${pct(r.back, r.sent)}</td><td>${r.sent - r.back}</td><td>${r.nw}</td><td>${r.was}</td><td>${r.fresh}</td></tr>`).join("")}
            <tr class="total"><td><strong>المجموع</strong></td><td><strong>${tot.sent}</strong></td><td><strong>${tot.back}</strong>${pct(tot.back, tot.sent)}</td><td><strong>${tot.sent - tot.back}</strong></td><td><strong>${tot.nw}</strong></td><td><strong>${tot.was}</strong></td><td><strong>${tot.fresh}</strong></td></tr></tbody>
        </table></div>
      </section>
      <section class="card">
        <h2>🗂️ الفورم القديم (${old.length})</h2>
        <p class="hint">شخص واحد لكل رقم هاتف (آخر إجابة له). البيانات من شيت الفورم القديم حتى 8.12.2026، ولا تتغيّر؛ عمود «بالاستمارة الجديدة» يتحدّث وحده.</p>
        <div class="bar filters">
          <input id="oSearch" placeholder="بحث بالاسم، البريد، أو التخصص…" aria-label="بحث">
          <select id="oUni" aria-label="الجامعة"><option value="">كل الجامعات</option>${uniOpts}</select>
          <select id="oBack" aria-label="الاستمارة الجديدة"><option value="">الكل</option><option value="no">لم يسجّلوا بعد</option><option value="yes">سجّلوا من جديد</option></select>
          <label class="check"><input type="checkbox" id="oSent" checked> فقط من أُرسل لهم بريد</label>
          <button class="btn small ghost" id="oCsv">تنزيل Excel</button>
        </div>
        <p class="muted small" id="oCount"></p>
        <div class="table-wrap"><table class="people">
          <thead><tr><th>الاسم</th><th>الجامعة</th><th>اللقب</th><th>المجال</th><th>بريد الفورم القديم</th><th>بالاستمارة الجديدة</th><th>تواصل</th></tr></thead>
          <tbody>${old.map((p, i) => `<tr data-i="${i}" data-uni="${esc(p.uni)}" data-sent="${p.email_sent ? "yes" : "no"}" data-back="${p.match ? "yes" : "no"}" data-q="${esc([p.name, p.email, p.email2, p.field, p.hometown].join(" ").toLowerCase())}">
            <td><strong>${esc(p.name)}</strong>${p.hometown ? `<br><small class="muted">${esc(p.hometown)}</small>` : ""}</td>
            <td>${esc(p.uni === "أخرى" ? p.institution_other || "أخرى" : short(p.uni))}</td>
            <td>${esc(p.level)}</td>
            <td>${esc(p.field || p.area)}${p.field && p.area && p.area !== "آخر" ? `<br><small class="muted">${esc(p.area)}</small>` : ""}</td>
            <td>${p.email_sent ? '<small class="ok">✓ أُرسل</small>' : `<small class="muted">${p.excluded ? "مستثنى" : "لم يُرسل"}</small>`}</td>
            <td>${p.match ? `<small class="ok">✓ ${esc(dt(p.match.created_at))}</small>${p.how === "email" ? '<br><small class="muted">حسب البريد</small>' : ""}` : '<small class="warn">✕ لم يسجّل بعد</small>'}</td>
            <td class="contact">${waLink(p.phone)}${mailLink(p.email2 || p.email)}</td>
          </tr>`).join("")}</tbody>
        </table></div>
      </section>
      <section class="card">
        <h2>🌱 جدد: لم يكونوا في الفورم القديم (<span id="fCountH">${fresh.length}</span>)</h2>
        <div class="table-wrap"><table class="people">
          <thead><tr><th>التاريخ</th><th>الاسم</th><th>الجامعة</th><th>اللقب</th><th>المجال</th></tr></thead>
          <tbody>${fresh.map((x) => `<tr data-fresh data-uni="${esc(x.uni)}"><td><small>${esc(dt(x.created_at))}</small></td><td><strong>${esc(x.name)}</strong></td><td>${esc(x.institution)}</td><td>${esc(x.level)}</td><td>${esc(x.field)}</td></tr>`).join("")}</tbody>
        </table></div>
      </section>`;
    const rows = [...box.querySelectorAll("tr[data-i]")], frows = [...box.querySelectorAll("tr[data-fresh]")];
    const $ = (id) => document.getElementById(id);
    const apply = () => {
      const q = $("oSearch").value.trim().toLowerCase(), u = $("oUni").value, b = $("oBack").value, onlySent = $("oSent").checked;
      let n = 0;
      rows.forEach((tr) => { tr.hidden = (q && !tr.dataset.q.includes(q)) || (u && tr.dataset.uni !== u) || (b && tr.dataset.back !== b) || (onlySent && tr.dataset.sent !== "yes"); if (!tr.hidden) n++; });
      $("oCount").textContent = `يظهر ${n} من ${rows.length}`;
      let f = 0;
      frows.forEach((tr) => { tr.hidden = !!(u && tr.dataset.uni !== u); if (!tr.hidden) f++; });
      $("fCountH").textContent = f;
      box.querySelectorAll("tr[data-pick]").forEach((tr) => tr.classList.toggle("on", tr.dataset.pick === u));
    };
    ["oSearch", "oUni", "oBack", "oSent"].forEach((id) => $(id).addEventListener(id === "oSearch" ? "input" : "change", apply));
    box.querySelectorAll("tr[data-pick]").forEach((tr) => tr.addEventListener("click", () => { $("oUni").value = $("oUni").value === tr.dataset.pick ? "" : tr.dataset.pick; apply(); }));
    apply();
    $("oCsv").addEventListener("click", () => {
      const shown = rows.filter((tr) => !tr.hidden).map((tr) => old[+tr.dataset.i]);
      downloadCsv("الفورم القديم", ["الاسم", "الجامعة", "اللقب", "المجال", "التخصص", "البلدة", "الهاتف", "البريد الجامعي", "البريد الشخصي", "أُرسل بريد", "بالاستمارة الجديدة"],
        shown.map((p) => [p.name, p.uni === "أخرى" ? p.institution_other || "أخرى" : p.uni, p.level, p.area, p.field, p.hometown, p.phone, p.email, p.email2, p.email_sent ? "نعم" : "", p.match ? "نعم" : ""]));
    });
  }

  // ---------------------------------------------------------------------------
  // numbers: meetups (what this person may see) and, for admins, members
  // ---------------------------------------------------------------------------
  async function drawNumbers(box) {
    const t = today();
    const mine = S.meetups.filter((m) => (S.admin || canEdit(m.university)) && (!S.uniFilter || m.university === S.uniFilter));
    const regs = S.regs.filter((r) => mine.some((m) => m.id === r.meetup_id));
    const past = mine.filter((m) => m.date < t);
    const pastRegs = regs.filter((r) => past.some((m) => m.id === r.meetup_id));
    const marked = past.filter((m) => regs.some((r) => r.meetup_id === m.id && r.attended)); // meetups where attendance was taken
    const markedRegs = regs.filter((r) => marked.some((m) => m.id === r.meetup_id));
    const rate = markedRegs.length ? Math.round((markedRegs.filter((r) => r.attended).length / markedRegs.length) * 100) + "%" : "—";
    const perMeetup = mine.slice().sort((a, b) => b.date.localeCompare(a.date)).map((m) => {
      const rs = regs.filter((r) => r.meetup_id === m.id);
      return `<tr><td>${esc(dateAr(m.date, { day: "numeric", month: "short", year: "2-digit" }))}</td><td>${esc(shortName(m.university))}</td><td>${esc(L(m.title) || "—")}</td>
        <td>${rs.length}</td><td>${rs.filter((r) => r.attended).length || (m.date < t ? "—" : "")}</td><td>${rs.filter((r) => Number(r.amount) > 0 && r.paid).length}/${rs.filter((r) => Number(r.amount) > 0).length}</td></tr>`;
    }).join("");
    box.innerHTML = `
      <h2 class="sec">📅 اللقاءات${S.admin ? "" : " (جامعاتكم)"}</h2>
      <div class="kpis">
        ${kpi("لقاءات", mine.length, `${past.length} سابقة · ${mine.length - past.length} قادمة`)}
        ${kpi("تسجيلات", regs.length, past.length ? `بمعدّل ${Math.round(pastRegs.length / past.length)} للقاء` : "")}
        ${kpi("نسبة الحضور", rate, marked.length ? `في ${marked.length} لقاءات سُجّل فيها الحضور` : "أشّروا «حضر» لتظهر")}
      </div>
      <div class="stats-2">
        ${bars("تسجيلات حسب الجامعة", countBy(regs, (r) => shortName((mine.find((m) => m.id === r.meetup_id) || {}).university)))}
        ${bars("المسجّلون حسب المرحلة", countBy(regs, (r) => r.level))}
        ${bars("الطعام الأكثر طلبًا", countBy(regs.filter((r) => r.food && r.food !== "بدون طعام"), (r) => r.food), { top: 10 })}
        ${bars("من أين يأتي المسجّلون", countBy(regs, (r) => r.institution), { top: 10 })}
      </div>
      <section class="card"><h3>كل لقاء</h3><div class="table-wrap"><table class="people"><thead><tr><th>التاريخ</th><th>الجامعة</th><th>الموضوع</th><th>سجّلوا</th><th>حضروا</th><th>دفعوا</th></tr></thead><tbody>${perMeetup || `<tr><td colspan="6" class="muted">لا لقاءات بعد.</td></tr>`}</tbody></table></div></section>
      ${S.admin ? `<h2 class="sec">👤 الأعضاء</h2><div id="memberNumbers"><p class="muted">جارٍ التحميل…</p></div>` : ""}`;
    fillBars(box);
    if (!S.admin) return;
    const [j, pr] = await Promise.all([
      allRows(() => sb.from("join_requests").select("created_at, institution, level, field, gender, birth_year, hometown, whatsapp, academic_status").order("created_at")),
      allRows(() => sb.from("profiles").select("approved, visibility").order("created_at")),
    ]);
    const el = document.getElementById("memberNumbers");
    if (!el) return;
    if (j.error) { el.innerHTML = `<p class="err">${esc(errText(j.error))}</p>`; return; }
    const js = j.data || [], profs = pr.data || [];
    // last 12 months, oldest first
    const months = {}, now = new Date();
    for (let i = 11; i >= 0; i--) { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); months[d.toLocaleDateString("ar-PS-u-nu-latn", { month: "short", year: "2-digit" })] = 0; }
    js.forEach((x) => { const k = new Date(x.created_at).toLocaleDateString("ar-PS-u-nu-latn", { month: "short", year: "2-digit" }); if (k in months) months[k]++; });
    const age = (y) => { if (!y) return ""; const a = now.getFullYear() - y; return a < 22 ? "أقل من 22" : a < 26 ? "22–25" : a < 30 ? "26–29" : a < 35 ? "30–34" : "35 وأكثر"; };
    const ageOrder = ["أقل من 22", "22–25", "26–29", "30–34", "35 وأكثر"];
    const ages = countBy(js, (x) => age(x.birth_year));
    el.innerHTML = `
      <div class="kpis">
        ${kpi("طلبات انضمام", js.length, `${js.filter((x) => new Date(x.created_at) > new Date(Date.now() - 30 * 864e5)).length} في آخر 30 يومًا`)}
        ${kpi("في الواتساب", js.filter((x) => x.whatsapp).length, `${js.filter((x) => !x.whatsapp).length} بانتظار الإضافة`)}
        ${kpi("ملفات في الدليل", profs.filter((p) => p.approved).length, `${profs.filter((p) => p.approved && p.visibility === "public").length} عامة · ${profs.filter((p) => p.approved && p.visibility === "members").length} للأعضاء · ${profs.filter((p) => !p.approved).length} بانتظار الموافقة`)}
      </div>
      <div class="stats-2">
        ${bars("طلبات الانضمام في آخر 12 شهرًا", months, { keepOrder: true })}
        ${bars("حسب المؤسسة", countBy(js, (x) => x.institution))}
        ${bars("حسب المستوى الأكاديمي", countBy(js, (x) => x.level))}
        ${bars("حسب المجال", countBy(js, (x) => x.field))}
        ${bars("حسب العمر", Object.fromEntries(ageOrder.filter((k) => ages[k]).map((k) => [k, ages[k]])), { keepOrder: true })}
        ${bars("البلدات الأكثر (أعلى 10)", countBy(js, (x) => (x.hometown || "").trim()), { top: 10 })}
        ${Object.keys(countBy(js, (x) => x.gender)).length ? bars("حسب الجنس", countBy(js, (x) => x.gender)) : ""}
      </div>`;
    fillBars(el);
  }

  // ---------------------------------------------------------------------------
  // start
  // ---------------------------------------------------------------------------
  sb.auth.onAuthStateChange((event) => { if (event === "SIGNED_OUT") { S.user = null; drawSignIn(""); } });
  sb.auth.getSession().then(({ data }) => {
    if (data && data.session) { S.user = data.session.user; loadAll(); } else drawSignIn("");
  });
})();
