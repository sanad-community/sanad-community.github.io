// Each university can have meetup defaults (data/meetup-defaults.json, «⚙️ إعدادات الجامعات» on the admin page):
// anything a meetup leaves empty (or set to "default") is taken from its university's defaults.
// The same rule is in forms.js and the Apps Script (Code.gs).
// now in Israel as "YYYY-MM-DDTHH:MM", to compare with a registration deadline (its day + its time, 23:59 if none)
const israelNow = () => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit",
  day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`; };
const beforeDeadline = (m) => !m.deadline || israelNow() <= `${String(m.deadline).slice(0, 10)}T${m.deadlineTime || "23:59"}`;
function withMeetupDefaults(m, all) {
  const d = (all || []).find((x) => x && x.university === m.university) || {};
  const empty = (v) => v == null || v === "" || v === "default" || (Array.isArray(v) ? !v.length : typeof v === "object" && !Object.values(v).some((x) => String(x || "").trim()));
  const out = { ...m };
  ["start", "end", "mode", "place", "foodMode", "food", "foodNote", "price", "paymentLink"].forEach((k) => { if (empty(out[k]) && !empty(d[k])) out[k] = d[k]; });
  out.entryPermit = !!(m.entryPermit || d.entryPermit);
  if (empty(out.mode)) out.mode = "in-person";
  if (empty(out.foodMode)) out.foodMode = (out.food || []).length ? "choices" : "none";
  return out;
}

(async function () {
  const C = window.SANAD;
  // Content lives in data/*.json (edited through Pages CMS; the meetups files are written from the admin page); merge it in before rendering
  const DATA_FILES = ["site", "team", "programs", "communities", "spotlight", "faq", "home", "news", "meetups", "meetups-past", "meetups-history", "meetup-defaults", "map"];
  // the meetups straight from the database (content.js); not when saving the pages (?prerender), which use the files
  const live = window.sanadLiveMeetups && !new URLSearchParams(location.search).has("prerender") ? window.sanadLiveMeetups() : null;
  try {
    const parts = await Promise.all(DATA_FILES.map((f) => fetch(`data/${f}.json`, { cache: "no-cache" }).then((r) => {
      if (!r.ok) throw new Error(f);
      return r.json();
    })));
    parts.forEach((p) => Object.assign(C, p));
    Object.assign(C, await live); // (null = the database didn't answer: the files stay)
    // upcoming meetups + the archive of past ones («اللقاءات السابقة»), so the calendar keeps its history
    // + older meetups kept by hand (data/meetups-history.json, from before the admin page), unless the database has the same one
    const seen = new Set((C.meetups || []).concat(C.pastMeetups || []).map((m) => `${m.date}|${m.university}`));
    C.meetups = (C.meetups || []).concat(C.pastMeetups || [], (C.meetupsHistory || []).filter((m) => !seen.has(`${m.date}|${m.university}`)))
      .map((m) => withMeetupDefaults(m, C.meetupDefaults));
  } catch (e) {
    document.body.insertAdjacentHTML("afterbegin", '<p style="margin:0;padding:12px 16px;background:#fbeed6;color:#7a4b00;text-align:center">Content could not be loaded. Open the site through a web server (e.g. <code>python3 -m http.server</code>), not as a file.</p>');
    return;
  }
  // Member directory switch (data/site.json, in Pages CMS): its menu links hide until it is open
  const md = C.memberDirectory || {};
  const mdOpen = md.enabled || (md.openOn && new Date() >= new Date(md.openOn + "T00:00:00"));
  if (!mdOpen) document.querySelectorAll('.nav a[href="members"], .nav a.nav-signin').forEach((a) => a.remove());
  // A person counts only if they have a name; empty leads/members from the editor are dropped
  const named = (p) => p && p.name && (p.name.ar || p.name.en);
  C.teams.forEach((tm) => { tm.lead = named(tm.lead) ? tm.lead : null; tm.members = (tm.members || []).filter(named); });
  // Members appear in a random order on every visit (the lead always comes first, shown separately);
  // a team with «keepOrder» keeps its order, and a «pinned» member keeps their place
  // (scripts/prerender.mjs saves the pages with ?prerender: no random order there, so a page only changes when its content does)
  const PRERENDER = new URLSearchParams(location.search).has("prerender");
  C.teams.forEach((tm) => {
    if (tm.keepOrder || PRERENDER) return;
    const free = tm.members.map((m, i) => (m.pinned ? -1 : i)).filter((i) => i >= 0);
    const moved = free.map((i) => tm.members[i]);
    for (let i = moved.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [moved[i], moved[j]] = [moved[j], moved[i]]; }
    free.forEach((slot, k) => { tm.members[slot] = moved[k]; });
  });
  let lang = "ar";
  const LANGS = { ar: "عربي", en: "English", he: "עברית" };
  try { lang = localStorage.getItem("sanad-lang") || "ar"; } catch (e) {}
  if (!LANGS[lang]) lang = "ar";

  // Text in the current language; Hebrew falls back to English, then Arabic
  const t = (v) => (v && typeof v === "object" ? v[lang] || (lang !== "ar" && v.en) || v.ar : v || "");
  const ui = (k) => t(C.ui[k]);
  // the word after a number: in Arabic it changes from 11 on (8 متطوّعين, 21 متطوّعًا)
  const countWord = (k, n) => (lang === "ar" && C.ui[k].ar11 && n % 100 > 10 ? C.ui[k].ar11 : ui(k));
  const $ = (s) => document.querySelector(s);
  // Pages share this script; sections missing from the current page are skipped.
  const set = (sel, html) => { const el = $(sel); if (el) el.innerHTML = html; };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // external links open in a new tab; links inside the site (e.g. form.html?f=mentee) stay in this one
  const ext = (href, label, cls) => `<a${cls ? ` class="${cls}"` : ""} href="${esc(href)}"${/^https?:/.test(href) ? ' target="_blank" rel="noopener"' : ""}>${esc(label)}</a>`;

  const STATUS = { active: "statusActive", forming: "statusForming", planned: "statusPlanned", future: "statusFuture" };
  const badge = (s) => `<span class="badge badge-${s}">${esc(ui(STATUS[s]))}</span>`;
  // active things always come first, then in development, then planned (otherwise the order in the data stays)
  const RANK = { active: 0, forming: 1, planned: 2, future: 3 };
  const activeFirst = (list) => list && list.sort((a, b) => (RANK[a.status] ?? 4) - (RANK[b.status] ?? 4));
  activeFirst(C.programs);
  activeFirst(C.communities);

  const ICONS = {
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M12 13v5M9.5 15.5h5"/>',
    briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18M11 13v2h2v-2"/>',
    // fields («لمن سند؟»)
    life: '<path d="M7 3c0 4.5 10 4.5 10 9s-10 4.5-10 9M17 3c0 4.5-10 4.5-10 9s10 4.5 10 9"/><path d="M8.2 5h7.6M9 10.2h6M9 13.8h6M8.2 19h7.6"/>',
    medicine: '<path d="M3 12h4l2-5 4 10 2-5h6"/>',
    chemistry: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3"/><path d="M7.5 15h9"/>',
    physics: '<circle cx="12" cy="12" r="1.6" fill="currentColor"/><ellipse cx="12" cy="12" rx="9" ry="3.6"/><ellipse cx="12" cy="12" rx="9" ry="3.6" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.6" transform="rotate(120 12 12)"/>',
    math: '<path d="M17 5H7l6 7-6 7h10"/>',
    code: '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 5l-3 14"/>',
    gear: '<path d="M18.80 10.34 L21.39 10.58 L21.39 13.42 L18.80 13.66 L17.98 15.63 L19.65 17.64 L17.64 19.65 L15.63 17.98 L13.66 18.80 L13.42 21.39 L10.58 21.39 L10.34 18.80 L8.37 17.98 L6.36 19.65 L4.35 17.64 L6.02 15.63 L5.20 13.66 L2.61 13.42 L2.61 10.58 L5.20 10.34 L6.02 8.37 L4.35 6.36 L6.36 4.35 L8.37 6.02 L10.34 5.20 L10.58 2.61 L13.42 2.61 L13.66 5.20 L15.63 6.02 L17.64 4.35 L19.65 6.36 L17.98 8.37Z"/><circle cx="12" cy="12" r="3"/>',
    more: '<circle cx="6" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="18" cy="12" r="1.4" fill="currentColor"/>',
    community: '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 19c0-3.3 2.7-6 6-6s6 2.7 6 6M14 14.5c.9-.6 1.9-1 3-1 2.5 0 4 2 4 4.5"/>',
    mentor: '<path d="M4 20V10l8-6 8 6v10"/><path d="M9 20v-6h6v6"/>',
    network: '<circle cx="5" cy="6" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="12" cy="18" r="2"/><circle cx="12" cy="10" r="2"/><path d="M6.7 7l3.6 2M17.3 7l-3.6 2M12 12v4"/>',
    growth: '<path d="M4 20h16M7 16v-4M12 16V8M17 16V5"/>',
    spotlight: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
    directory: '<rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="12" cy="10" r="3"/><path d="M7.5 17.5c.8-2 2.5-3 4.5-3s3.7 1 4.5 3"/>',
    handshake: '<path d="M3 11l4-4 3 2 3-2 4 0 4 4"/><path d="M7 7l-4 4 6 6c.8.8 2 .8 2.8 0l5.7-5.7"/><path d="M10 14l2 2M12.5 11.5l2 2"/>',
    gathering: '<path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9s1.3-6.3 3.8-9z"/>',
    heart: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.3a4.2 4.2 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z"/>',
    home: '<path d="M4 11l8-7 8 7"/><path d="M6 9.5V20h12V9.5"/><path d="M12 17.5s-3-1.8-3-4a1.6 1.6 0 0 1 3-.8 1.6 1.6 0 0 1 3 .8c0 2.2-3 4-3 4z"/>',
    voice: '<path d="M4 10v4h3l8 4V6l-8 4z"/><path d="M18.5 9a4.5 4.5 0 0 1 0 6"/>',
    open: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8.5 11V7.5a3.5 3.5 0 0 1 6.6-1.6"/><path d="M12 15v2"/>'
  };
  // Icon for each value (by its English name; a value can also set its own "icon")
  const VALUE_ICONS = { "Mutual support": "community", Belonging: "home", Collaboration: "handshake", Empowerment: "growth", Representation: "voice", Accessibility: "open", Volunteerism: "heart" };
  const SOCIAL_ICONS = {
    instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".8" fill="currentColor"/>',
    linkedin: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 10.5V17M8 7.5v.01M12 17v-6.5M12 13.5c0-1.7 1-3 2.5-3s2.5 1 2.5 3V17"/>',
    youtube: '<rect x="2.5" y="5" width="19" height="14" rx="4"/><path d="M10 9.5v5l4.5-2.5z" fill="currentColor"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z"/>',
    email: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5L12 13l8.5-6.5"/>'
  };
  const socialIcon = (k) => `<svg class="social-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SOCIAL_ICONS[k]}</svg>`;

  const icon = (k) => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICONS[k] || ""}</svg>`;


  // Short university name for narrow cards (e.g. "HUJI"), matched by the university's English name
  const shortAffiliation = (aff) => {
    if (!aff) return "";
    const c = C.communities.find((x) => x.name.en === aff.en);
    return c && c.short ? t(c.short) : t(aff);
  };

  // Accepts a name (string or {ar,en}) or a member object
  const asMember = (p) => (p && p.name ? p : { name: p });
  // Photo with the initial underneath; a missing or broken image falls back to the initial
  const photo = (m, cls) => `<span class="${cls}"><span class="initial">${esc(t(m.name).charAt(0))}</span>${
    m.photo ? `<img src="${esc(m.photo)}" alt="${esc(t(m.name))}" loading="lazy" onerror="this.remove()">` : ""}</span>`;

  // Personal website or LinkedIn link shown next to a person's name
  // up to two links (link + link2, e.g. LinkedIn and a personal website), each with its icon
  function profileLink(m) {
    return [...new Set([m.link || m.linkedin, m.link2].filter(Boolean))].map((href) => {
      const isLinkedIn = /linkedin\.com/.test(href);
      const label = `${t(m.name)} — ${isLinkedIn ? "LinkedIn" : ui("website")}`;
      return `<a class="profile-link" href="${esc(href)}" target="_blank" rel="noopener" aria-label="${esc(label)}" title="${esc(label)}">${socialIcon(isLinkedIn ? "linkedin" : "globe")}</a>`;
    }).join("");
  }

  // Compact person row (homepage)
  function person(p, sub, extraClass) {
    const m = asMember(p);
    const name = t(m.name);
    const avatar = photo(m, "avatar");
    const lines = [sub, t(m.role), shortAffiliation(m.affiliation)].filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join("");
    return `<div class="person${extraClass ? " " + extraClass : ""}">${avatar}<div><strong>${esc(name)}${profileLink(m)}</strong>${lines}</div></div>`;
  }

  // «منسّقة الفريق» / «منسّق الفريق» when the lead's gender is in the data ("f" / "m"), else «منسّق/ة الفريق»
  const leadTag = (p) => ui(p && p.gender === "f" ? "teamLeadF" : p && p.gender === "m" ? "teamLeadM" : "teamLead");
  // «عضو / عضوان / 3 أعضاء / 11 عضوًا»
  const membersCount = (n) => lang !== "ar" ? `${n} ${ui(n === 1 ? "teamCount1" : "teamCount2")}` : n === 1 ? ui("teamCount1") : n === 2 ? ui("teamCount2") : `${n} ${ui(n % 100 > 10 ? "teamCountMany" : "teamCountFew")}`;

  // Photo card (team page)
  function member(p, tag, extraClass) {
    const m = asMember(p);
    const name = t(m.name);
    // a role inside the team (e.g. «مسؤولة المحتوى») shows on the photo, like the lead's tag
    if (!tag && t(m.role)) { tag = t(m.role); extraClass = `${extraClass || ""} member-role`.trim(); }
    const lines = [tag === t(m.role) ? "" : t(m.role), shortAffiliation(m.affiliation)].filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join("");
    return `<figure class="member${extraClass ? " " + extraClass : ""}">
      ${photo(m, "member-photo")}
      ${tag ? `<span class="member-tag">${esc(tag)}</span>` : ""}
      <figcaption><strong>${esc(name)}${profileLink(m)}</strong>${lines}</figcaption>
    </figure>`;
  }

  function renderHome() {
    drawUpcomingMeetups();

    // News: first item featured with image, the rest as a compact list
    const news = C.news || [];
    const newsSection = $("#news");
    if (newsSection) newsSection.hidden = !news.length;
    if (news.length) {
      const [top, ...rest] = news;
      const meta = (n) => `<div class="news-meta"><span class="news-tag">${esc(t(n.tag))}</span>${t(n.date) ? `<span class="news-date">${esc(t(n.date))}</span>` : ""}</div>`;
      set("#newsList", `
        <a class="news-featured" href="${esc(top.link || "#")}">
          ${top.image ? `<div class="news-featured-img"><img src="${esc(top.image)}" alt="" loading="lazy"></div>` : ""}
          <div class="news-featured-body">
            ${t(top.badge) ? `<span class="announce-badge"><span class="pulse" aria-hidden="true"></span>${esc(t(top.badge))}</span>` : ""}
            ${meta(top)}
            <h3>${esc(t(top.title))}</h3>
            <p>${esc(t(top.text))}</p>
            <span class="btn btn-primary">${esc(t(top.linkLabel) || ui("readMore"))}</span>
          </div>
        </a>
        <ul class="news-list">${rest.map((n) => `
          <li><a class="news-item" href="${esc(n.link || "#")}">
            <span class="news-icon">${icon(n.icon)}</span>
            <span class="news-item-body">${meta(n)}<strong>${esc(t(n.title))}</strong><span class="news-text">${esc(t(n.text))}</span></span>
            <span class="news-arrow" aria-hidden="true">←</span>
          </a></li>`).join("")}
        </ul>`);
    }

    // «لمن سند؟» as a path: each stage numbered along one line
    set("#audience", C.audience.map((a, i) => `<li><span class="journey-dot" aria-hidden="true">${i + 1}</span><span class="journey-label">${esc(t(a))}</span></li>`).join(""));
    // the fields, as chips, then «وغيرها»
    set("#audienceFields", (C.audienceFields || []).map((f) => `<li>${ICONS[f.icon] ? `<span class="field-icon">${icon(f.icon)}</span>` : ""}<span>${esc(t(f))}</span></li>`).join("")
      + `<li class="is-more"><span class="field-icon">${icon("more")}</span><span>${esc(ui("audienceFieldsMore"))}</span></li>`);
    set("#values", C.values.map((v) => {
      const k = v.icon || VALUE_ICONS[v.name.en];
      return `<li>${ICONS[k] ? `<span class="value-icon">${icon(k)}</span>` : ""}<strong>${esc(t(v.name))}</strong><span>${esc(t(v.text))}</span></li>`;
    }).join(""));

    set("#communityList", C.communities.map((c) => `
      <article class="card card-${c.status}">
        <div class="card-top">${badge(c.status)}</div>
        <h3>${esc(t(c.name))}</h3>
        ${t(c.note) ? `<p class="card-note">${esc(t(c.note))}</p>` : ""}
      </article>`).join("") + `
      <a class="card card-invite" href="#volunteer">
        <span class="card-invite-plus" aria-hidden="true">+</span>
        <span class="card-invite-body"><strong>${esc(ui("uniInviteTitle"))}</strong> <span>${esc(ui("uniInviteText"))}</span></span>
        <span class="card-invite-link">${esc(ui("ctaVolunteer"))} <span aria-hidden="true">←</span></span>
      </a>`);

    // the home page leaves out programs marked "onHome": false (they stay on the programs page)
    set("#programList", C.programs.filter((x) => x.onHome !== false).map(programCard).join(""));

    // Phones: a value's sentence opens with a tap (see styles.css)
    if (!window.__homeToggles) {
      window.__homeToggles = true;
      document.addEventListener("click", (e) => {
        const val = e.target.closest("#values li");
        if (val && window.matchMedia("(max-width: 600px)").matches) val.classList.toggle("is-open");
      });
    }


    set("#faqList", (C.faq || []).map((f) => {
      // a question can have a link, and more in "links" (e.g. a page and an email)
      const links = [f.link, ...(f.links || [])].filter((l) => l && l.href).map((l) => {
        const href = l.href === "joinForm" ? "join" : l.href;
        return /^https?:/.test(href) ? ext(href, t(l.label), "card-link") : `<a class="card-link" href="${esc(href)}">${esc(t(l.label))}</a>`;
      });
      return `<details class="faq-item">
        <summary>${esc(t(f.q))}</summary>
        <div class="faq-answer"><p>${esc(t(f.a))}</p>${links.length > 1 ? `<div class="faq-links">${links.join("")}</div>` : links.join("")}</div>
      </details>`;
    }).join(""));

    // Team overview: overlapping avatars + counts, computed from the team data
    const people = [C.founder, ...C.teams.flatMap((tm) => [tm.lead, ...tm.members].filter(Boolean))].map(asMember)
      .filter((p, i, all) => all.findIndex((q) => q.name.en === p.name.en) === i); // someone in two teams counts once
    const unis = new Set(people.map((p) => p.affiliation && p.affiliation.en).filter(Boolean));
    const teamsWithPeople = C.teams.filter((tm) => tm.lead || tm.members.length);
    // the numbers under the home buttons: members (typed by hand in data/home.json, e.g. "+240") and volunteers (counted)
    const members = String(C.memberCount || "").trim();
    set("#heroStats", [
      members && `<li><strong dir="ltr">${esc(members)}</strong> ${esc(ui("statMembers"))}</li>`,
      `<li><strong>${people.length}</strong> ${esc(countWord("statVolunteers", people.length))}</li>`
    ].filter(Boolean).join(""));
    // Nine faces, all chosen at random on each visit; three of them always men (MEN, by English name). The rest go in «+N»
    const MEN = ["Fadi Khatib", "Mahmoud Abu-Rmilah", "Wajd Manadre", "Mahran Shehadeh"];
    if (!window.__avatarOrder) window.__avatarOrder = Object.fromEntries(people.map((p, i) => [p.name.en, PRERENDER ? i : Math.random()]));
    const byOrder = (a, b) => window.__avatarOrder[a.name.en] - window.__avatarOrder[b.name.en];
    const withPhoto = people.filter((p) => p.photo).sort(byOrder);
    const men = withPhoto.filter((p) => MEN.includes(p.name.en)).slice(0, 3);
    const others = withPhoto.filter((p) => !MEN.includes(p.name.en));
    const shown = [...men, ...others.slice(0, 9 - men.length)].sort(byOrder);
    set("#teamList", `
      <div class="avatar-stack">${shown.map((p) => photo(p, "avatar")).join("")}${people.length > shown.length ? `<span class="avatar avatar-more">+${people.length - shown.length}</span>` : ""}</div>
      <div class="team-stats">
        <div><strong>${people.length}</strong><span>${esc(countWord("statVolunteers", people.length))}</span></div>
        <div><strong>${teamsWithPeople.length}</strong><span>${esc(countWord("statTeams", teamsWithPeople.length))}</span></div>
        <div><strong>${unis.size}</strong><span>${esc(countWord("statUniversities", unis.size))}</span></div>
      </div>
      <ul class="chips team-chips">${teamsWithPeople.map((tm) => `<li><a href="team#team-${esc(tm.id)}">${esc(t(tm.name))}</a></li>`).join("")}</ul>`);
  }

  // Whole card links to the program's page
  const programHref = (p) => `program-${encodeURIComponent(p.id)}`; // each program has its own page (scripts/prerender.mjs)
  function programCard(p) {
    return `<a class="card program card-${p.status}" href="${programHref(p)}">
        <div class="card-top">${icon(p.icon)}${badge(p.status)}</div>
        <h3>${esc(t(p.name))}</h3>
        <p>${esc(t(p.text))}</p>
        <span class="card-link">${esc(ui("learnMore"))}</span>
      </a>`;
  }

  // Shared call-to-action buttons
  function buttons() {
    const L = C.links;
    return {
      join: `<a class="btn btn-primary" href="join">${esc(ui("joinForm"))}</a>`,
      whatsapp: L.whatsapp ? ext(L.whatsapp, ui("joinWhatsapp"), L.joinForm ? "btn btn-ghost" : "btn btn-primary") : "",
      ig: ext(L.instagram, ui("contactInstagram"), "btn btn-ghost"),
      // «تواصلوا معنا»: the suggestions and contact form
      mail: `<a class="btn btn-ghost" href="form?f=suggestions">${esc(ui("contactUs"))}</a>`
    };
  }

  // Highlighted call-out with an optional poster (opens in the lightbox)
  function announcement(an) {
    return `<div class="announce">
      ${an.poster ? `<div class="announce-poster"><button type="button" class="gallery-item" data-index="0" data-src="${esc(an.poster)}" data-caption="${esc(t(an.title))}"><img src="${esc(an.poster)}" alt="${esc(t(an.title))}"></button></div>` : ""}
      <div class="announce-body">
        ${an.closed ? `<span class="announce-badge is-closed">${esc(ui("regClosed"))}</span>`
          : t(an.badge) ? `<span class="announce-badge"><span class="pulse" aria-hidden="true"></span>${esc(t(an.badge))}</span>` : ""}
        <h2>${esc(t(an.title))}</h2>
        <p>${esc(t(an.text))}</p>
        ${(an.facts || []).length ? `<dl class="announce-facts">${an.facts.map((f) => `<div><dt>${esc(t(f.label))}</dt><dd>${esc(t(f.value))}</dd></div>`).join("")}</dl>` : ""}
        <div class="announce-actions">${an.closed ? `<span class="btn btn-ghost is-disabled" aria-disabled="true">${esc(ui("regClosed"))}</span>` : `
          ${an.embed ? `<button type="button" class="btn btn-primary form-open" data-embed="${esc(an.embed)}" data-title="${esc(t(an.title))}" data-link="${esc(an.link || "")}">${esc(ui("fillHere"))}</button>` : ""}
          ${an.link ? (an.link.startsWith("mailto:") ? `<a class="btn ${an.embed ? "btn-ghost" : "btn-primary"}" href="${esc(an.link)}">${esc(t(an.label))}</a>` : ext(an.link, an.embed ? ui("openInGoogle") : t(an.label), `btn ${an.embed ? "btn-ghost" : "btn-primary"}`)) : ""}`}
        </div>
      </div>
    </div>`;
  }

  function renderPrograms() {
    set("#allPrograms", C.programs.map(programCard).join(""));

    if (!$("#programHead")) return;
    const id = document.body.dataset.program || new URLSearchParams(location.search).get("p");
    const p = C.programs.find((x) => x.id === id) || C.programs.find((x) => (x.aliases || []).includes(id)); // (an old address opens the program it moved into)
    if (!p) {
      set("#programHead", `<h1>${esc(ui("programNotFound"))}</h1>`);
      set("#otherPrograms", C.programs.map(programCard).join(""));
      return;
    }
    document.title = `${t(p.name)} | SANAD`;
    // opened as program.html?p=…: the program's own page is the address search engines should keep
    if (!document.body.dataset.program) {
      const can = document.querySelector('link[rel="canonical"]') || document.head.appendChild(Object.assign(document.createElement("link"), { rel: "canonical" }));
      can.href = `https://sanad-community.org/program-${encodeURIComponent(p.id)}`;
    }

    const note = { forming: "noteForming", planned: "notePlanned" }[p.status];
    set("#programHead", `
      <div class="program-head-top">${icon(p.icon)}${badge(p.status)}</div>
      <h1>${esc(t(p.name))}</h1>
      ${String(t(p.intro || p.text)).split(/\n\s*\n/).map((para) => `<p class="lead narrow">${esc(para)}</p>`).join("")}
      ${t(p.tagline) ? `<p class="program-tagline">${esc(t(p.tagline))}</p>` : ""}
      ${(p.headButtons || []).some((b) => b.href) ? `<div class="actions">${p.headButtons.filter((b) => b.href).map((b) => ext(b.href, t(b.label), `btn ${b.primary ? "btn-primary" : "btn-ghost"}`)).join("")}</div>` : ""}
      ${note ? `<p class="status-note status-note-${p.status}">${esc(ui(note))}</p>` : ""}
      ${t(p.cohortsTitle) && (p.announcements || []).length ? `<p><a class="btn ${p.announcements.every((x) => x.closed) ? "btn-ghost" : "btn-primary"}" href="#cohorts">${esc(ui(p.announcements.every((x) => x.closed) ? "cohortsSee" : "cohortsJump"))}</a></p>` : (p.announcements || []).map(announcement).join("")}`);

    const team = p.team && C.teams.find((tm) => tm.id === p.team);
    const unis = C.communities;
    // the whole team behind the program (same data as the team page): the lead first, marked, then everyone else
    const teamBlock = team && (team.lead || team.members.length) ? `<div class="program-block program-team"><h2>${esc(ui("programTeam"))}</h2>
        <div class="members">
          ${team.lead ? member(team.lead, leadTag(team.lead), "member-lead") : ""}
          ${team.members.map((x) => member(x)).join("")}
        </div>
        <div class="actions"><a class="btn btn-ghost btn-small" href="team#team-${esc(team.id)}">${esc(ui("seeFullTeam"))}</a></div></div>` : "";
    const sectionsBlock = (p.sections || []).length ? `<div class="program-sections">${p.sections.map((sec) => `
        <div class="program-section">
          <h2>${esc(t(sec.title))}</h2>
          <ul class="check-list">${sec.items.map((it) => `<li>${esc(t(it))}</li>`).join("")}</ul>
        </div>`).join("")}</div>` : "";
    const activitiesBlock = (p.activities || []).length ? `<div class="program-block"><h2>${esc(t(p.activitiesTitle))}</h2>
        <ul class="activity-cards n-${p.activities.length}">${p.activities.map((a) => `<li>${ICONS[a.icon] ? `<span class="field-icon">${icon(a.icon)}</span>` : ""}<strong>${esc(t(a.name))}</strong><span>${esc(t(a.text))}</span></li>`).join("")}</ul></div>` : "";
    // tracks: a card each with its status (active ones first)
    const tracksBlock = (p.tracks || []).length ? `<div class="program-block"><h2>${esc(t(p.tracksTitle))}</h2>
        <ul class="track-cards n-${p.tracks.length}">${activeFirst(p.tracks.slice()).map((x) => `<li class="track-${esc(x.status || "")}"><div class="track-top"><strong>${esc(t(x.name))}</strong>${x.status ? badge(x.status) : ""}</div><span>${esc(t(x.text))}</span></li>`).join("")}</ul></div>` : "";
    // how it works: numbered steps
    const stepsBlock = (p.steps || []).length ? `<div class="program-block"><h2>${esc(t(p.stepsTitle))}</h2>
        <ol class="step-list">${p.steps.map((x, i) => `<li><span class="step-num">${i + 1}</span><div><strong>${esc(t(x.name))}</strong><span>${esc(t(x.text))}</span></div></li>`).join("")}</ol>
        ${t(p.stepsNote) ? `<p class="part-note">${esc(t(p.stepsNote))}</p>` : ""}</div>` : "";
    // current cohorts and registration: the posters, each with its facts (who for, dates, commitment...)
    const cohortsBlock = t(p.cohortsTitle) && (p.announcements || []).length ? `<div class="program-block" id="cohorts"><h2>${esc(t(p.cohortsTitle))}</h2>
        ${p.announcements.map(announcement).join("")}</div>` : "";
    // an initiative made of programs (parts): cards up top, then a section per program;
    // the part marked "main" holds the page's own blocks (goals, tracks, steps, areas, cohorts)
    const parts = p.parts || [];
    const partsBlock = parts.length ? `<div class="program-block"><h2>${esc(t(p.partsTitle))}</h2>
        <ul class="part-cards">${parts.map((x) => `<li><a href="#part-${esc(x.id)}"><div class="track-top"><strong>${esc(t(x.name))}</strong>${x.status ? badge(x.status) : ""}</div><span>${esc(t(x.summary))}</span></a></li>`).join("")}</ul></div>` : "";
    const partSection = (x) => `<section class="program-part" id="part-${esc(x.id)}">
        <div class="part-head"><h2>${esc(t(x.name))}</h2>${x.status ? badge(x.status) : ""}</div>
        ${t(x.text) ? `<p class="lead narrow">${esc(t(x.text))}</p>` : ""}
        ${t(x.tagline) ? `<p class="program-tagline">${esc(t(x.tagline))}</p>` : ""}
        ${x.main ? [sectionsBlock, tracksBlock, stepsBlock, activitiesBlock, cohortsBlock].join("") : ""}
        ${(x.topics || []).length ? `<div class="program-block"><h3 class="part-sub">${esc(t(x.topicsTitle))}</h3>
          <ul class="activity-cards topic-cards n-${x.topics.length}">${x.topics.map((y) => `<li><strong>${esc(t(y.name))}</strong><span>${esc(t(y.text))}</span></li>`).join("")}</ul></div>` : ""}
        ${(x.sections || []).filter((s) => (s.items || []).length).map((s) => `<div class="program-block"><div class="program-section"><h3 class="part-sub">${esc(t(s.title))}</h3>
          <ul class="check-list">${s.items.map((it) => `<li>${esc(t(it))}</li>`).join("")}</ul></div></div>`).join("")}
        ${t(x.note) ? `<p class="part-note">${esc(t(x.note))}</p>` : ""}
        ${x.button && x.button.href ? `<p class="part-action">${ext(x.button.href, t(x.button.label), "btn btn-ghost")}</p>` : ""}
      </section>`;
    // more lists of cards, each with its title (e.g. «مجالات التعاون»)
    const cardLists = (p.cardLists || []).filter((c) => (c.items || []).length).map((c) => `<div class="program-block"><h2>${esc(t(c.title))}</h2>${t(c.text) ? `<p class="muted list-intro">${esc(t(c.text))}</p>` : ""}
        <ul class="activity-cards topic-cards n-${c.items.length}">${c.items.map((y) => `<li><strong>${esc(t(y.name))}</strong><span>${esc(t(y.text))}</span></li>`).join("")}</ul></div>`).join("");
    // a highlighted box with a title and a text (e.g. «ملفكم الشخصي، بإدارتكم»)
    const infoBox = p.infoBox && t(p.infoBox.text) ? `<div class="program-block"><div class="nominate-box"><h2>${esc(t(p.infoBox.title))}</h2>${String(t(p.infoBox.text)).split(/\n+/).map((x) => `<p>${esc(x)}</p>`).join("")}
        ${p.infoBox.button && p.infoBox.button.href ? `<p>${ext(p.infoBox.button.href, t(p.infoBox.button.label), "btn btn-primary")}</p>` : ""}</div></div>` : "";
    // the nomination box ("hidden": kept as an idea, not shown)
    const nominate = p.nominate && p.nominate.href && !p.nominate.hidden ? `<div class="program-block"><div class="nominate-box">
          <h2>${esc(t(p.nominate.title))}</h2><p>${esc(t(p.nominate.text))}</p>
          <p>${ext(p.nominate.href, t(p.nominate.label), "btn btn-primary")}</p></div></div>` : "";
    if (parts.length) {
      set("#programBody", [
        partsBlock,
        parts.map(partSection).join(""),
        p.showVideos ? `<div class="program-block"><h2>${esc(ui("spotlightEpisodes"))}</h2><div id="episodes"></div></div>` : "",
        nominate,
        teamBlock
      ].join(""));
    } else if (p.showCommunities) {
      // the local communities page: calendar, universities, activities, past meetups, team
      set("#programBody", [
        `<div class="program-block" id="meetupCal"></div>`,
        `<div class="program-block" id="uniCards"></div>`,
        activitiesBlock,
        sectionsBlock,
        `<div class="program-block" id="meetupArchive"></div>`,
        nominate, // (e.g. «ترشيح متحدّث/ة» for the monthly meetups)
        teamBlock
      ].join(""));
      drawUniCards();
      drawMeetupArchive(p);
    } else {
      // the blocks in their usual order, or in the program's own "order" (e.g. ["sections", "activities", "tracks"])
      const blocks = {
        gallery: p.gallery && p.gallery.length ? `<div class="program-block">${gallery(p.gallery)}</div>` : "",
        sections: sectionsBlock + (t(p.sectionsNote) ? `<p class="part-note">${esc(t(p.sectionsNote))}</p>` : ""),
        tracks: tracksBlock, steps: stepsBlock, activities: activitiesBlock, cardLists, infoBox, cohorts: cohortsBlock,
        videos: p.showVideos ? `<div class="program-block"><h2>${esc(ui("spotlightEpisodes"))}</h2><div id="episodes"></div></div>` : "",
        nominate, team: teamBlock
      };
      // a comparison table (columns × rows)
      const cmp = p.compare && (p.compare.rows || []).length ? p.compare : null;
      blocks.compare = cmp ? `<div class="program-block"><h2>${esc(t(cmp.title))}</h2><div class="compare-wrap"><table class="compare">
        <thead><tr><th></th>${cmp.columns.map((c) => `<th scope="col">${esc(t(c))}</th>`).join("")}</tr></thead>
        <tbody>${cmp.rows.map((r) => `<tr><th scope="row">${esc(t(r.label))}</th>${r.cells.map((c) => `<td>${esc(t(c))}</td>`).join("")}</tr>`).join("")}</tbody></table></div></div>` : "";
      // the program's own events (hand-kept): upcoming ones, then past ones with photos
      const ev = p.events;
      if (ev) {
        // gatherings come from the meetups (made on the admin page with this place) plus any kept by hand
        const fromMeetups = ev.from ? (C.meetups || []).filter((m) => m.date && m.university === ev.from) : [];
        const items = fromMeetups.concat(ev.items || []).filter((e) => e.date).sort((a, b) => (a.date + (a.start || "")).localeCompare(b.date + (b.start || "")));
        const up = items.filter((e) => dayOf(e.date) >= today()), past = items.filter((e) => dayOf(e.date) < today()).reverse();
        const card = (e, isPast) => {
          const ph = (e.photos || []).map((s) => (typeof s === "string" ? { src: s } : s));
          const time = [e.start, e.end].filter(Boolean).join("–");
          const when = [fmtDay(e.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" }), time && t(ev.timeNote) ? `${time} (${t(ev.timeNote)})` : time].filter(Boolean).join(" · ");
          const where = e.mode === "online" ? ui("meetupOnline") : t(e.place);
          const reg = !isPast && e.university && meetupOpen(e) ? `<a class="btn btn-primary btn-small" href="meetup?m=${esc(meetupId(e))}">${esc(ui("meetupRegister"))}</a>`
            : !isPast && e.university ? `<span class="meetup-state">${esc(ui("calClosed"))}</span>` : e.link ? ext(e.link, t(e.linkLabel) || ui("meetupRegister"), "btn btn-primary btn-small") : "";
          return `<article class="past-meetup">
            ${ph.length ? `<div class="gallery past-photos">${ph.map((it, i) => `<button type="button" class="gallery-item${i ? " past-more" : ""}" data-index="${i}" data-src="${esc(it.src)}" data-caption="${esc(t(it.caption) || t(e.title))}"><img src="${esc(it.src)}" alt="${esc(t(it.caption) || t(e.title))}" loading="lazy"></button>`).join("")}</div>` : ""}
            <div class="past-info"><p class="past-date">${esc([when, where].filter(Boolean).join(" · "))}</p>
              <h3>${esc(t(e.title) || t(p.name))}</h3>${t(e.description || e.text) ? `<p class="muted event-text">${esc(t(e.description || e.text))}</p>` : ""}
              ${reg ? `<p>${reg}</p>` : ""}</div></article>`;
        };
        blocks.events = (up.length ? `<div class="program-block"><h2>${esc(t(ev.upcomingTitle))}</h2><div class="past-list event-list">${up.map((e) => card(e, false)).join("")}</div></div>` : "")
          + (past.length ? `<div class="program-block"><h2>${esc(t(ev.pastTitle))}</h2><div class="past-list">${past.map((e) => card(e, true)).join("")}</div></div>` : "");
      }
      const order = [...(p.order || []), ...Object.keys(blocks)].filter((k, i, all) => k in blocks && all.indexOf(k) === i);
      set("#programBody", order.map((k) => blocks[k]).join(""));
    }

    const b = buttons();
    const join = p.cta !== "contact";
    set("#programCta", `
      <h2>${esc(t(p.ctaTitle) || ui(join ? "ctaJoinTitle" : "ctaContactTitle"))}</h2>
      ${String(t(p.ctaText) || ui(join ? "ctaJoinText" : "ctaContactText")).split(/\n\s*\n/).map((x) => `<p>${esc(x)}</p>`).join("")}
      <div class="actions">${(p.ctaButtons || []).some((x) => x.href)
        ? p.ctaButtons.filter((x) => x.href).map((x) => ext(x.href, t(x.label), `btn ${x.primary ? "btn-primary" : "btn-ghost"}`)).join("")
        : p.ctaLink && p.ctaLink.href ? ext(p.ctaLink.href, t(p.ctaLink.label), "btn btn-primary") + b.ig : join ? b.join + b.whatsapp + b.ig : b.ig + b.mail}</div>`);

    set("#otherPrograms", C.programs.filter((x) => x !== p).map(programCard).join(""));
    drawMeetupCalendar();
  }

  // "SANAD around the world" map (data/map.json, switched on/off in Pages CMS).
  // The land outline (data/world.json) uses the Equal Earth projection; dots use the same formula.
  let world = null;
  const equalEarth = (lng, lat) => {
    const A1 = 1.340264, A2 = -0.081106, A3 = 0.000893, A4 = 0.003796, M = Math.sqrt(3) / 2;
    const l = (lng * Math.PI) / 180, th = Math.asin(M * Math.sin((lat * Math.PI) / 180)), t2 = th * th, t6 = t2 * t2 * t2;
    return [(l * Math.cos(th)) / (M * (A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2))) * 100, -th * (A1 + A2 * t2 + t6 * (A3 + A4 * t2)) * 100];
  };
  // Home page: sections alternate plain / tinted (the green join band counts as a dark one), skipping hidden ones
  function stripeSections() {
    let dark = false;
    document.querySelectorAll("main > section.section:not([hidden])").forEach((s) => {
      dark = s.classList.contains("join") ? true : !dark;
      if (!s.classList.contains("join")) s.classList.toggle("section-tint", dark);
    });
  }
  async function renderWorldMap() {
    const sec = $("#world");
    if (!sec) return;
    const places = ((C.worldMap && C.worldMap.places) || []).filter((p) => p.lat != null && p.lng != null && p.city);
    sec.hidden = !(C.worldMap && C.worldMap.enabled && places.length);
    stripeSections();
    if (sec.hidden) return;
    if (!world) {
      try { world = await (await fetch("data/world.json")).json(); } catch (e) { sec.hidden = true; return; }
    }
    const abroad = places.filter((p) => p.kind !== "home");
    const people = abroad.reduce((n, p) => n + (Number(p.count) || 0), 0);
    const countries = new Set(abroad.map((p) => t(p.country))).size;
    const label = (p) => `${t(p.city)}${p.kind === "home" ? "" : `، ${t(p.country)}`} · ${p.kind === "home" && t(p.note) ? t(p.note) : `${Number(p.count) || 0} ${ui("worldPeople")}`}`;
    const dots = places.slice().sort((a, b) => (b.count || 0) - (a.count || 0)).map((p) => {
      const [x, y] = equalEarth(Number(p.lng), Number(p.lat));
      const r = p.kind === "home" ? 5 : 2.6 + Math.sqrt(Number(p.count) || 1) * 1.3;
      return `<g class="wm-dot wm-${p.kind === "home" ? "home" : "abroad"}" tabindex="0" data-label="${esc(label(p))}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">
        ${p.kind === "home" ? `<circle class="wm-pulse" r="${r}"/>` : ""}<circle r="${r.toFixed(1)}"/><title>${esc(label(p))}</title></g>`;
    }).join("");
    // places grouped by country, abroad only
    const byCountry = {};
    abroad.forEach((p) => { (byCountry[t(p.country)] = byCountry[t(p.country)] || []).push(p); });
    const home = places.filter((p) => p.kind === "home");
    $("#worldMap").innerHTML = `
      <p class="wm-stats"><strong>${people}</strong> ${esc(ui("worldStats"))} <strong>${countries}</strong> ${esc(ui("worldCountries"))}</p>
      <div class="wm-frame">
        <svg class="wm-svg" viewBox="${world.viewBox.join(" ")}" role="img" aria-label="${esc(ui("worldKicker"))}">
          <path class="wm-land" d="${world.land}"/>${dots}
        </svg>
        <div class="wm-tip" hidden></div>
      </div>
      <div class="wm-list">
        ${home.length ? `<div class="wm-group"><h3>${esc(ui("worldHome"))}</h3><ul>${home.map((p) => `<li><span>${esc(t(p.city))}</span><span class="wm-count">${esc(t(p.note) || p.count || "")}</span></li>`).join("")}</ul></div>` : ""}
        <div class="wm-group wm-group-wide"><h3>${esc(ui("worldAbroad"))}</h3><ul>${Object.keys(byCountry).sort((a, b) => a.localeCompare(b, lang)).map((c) =>
          `<li><span><strong>${esc(c)}</strong> · ${byCountry[c].map((p) => esc(t(p.city))).join("، ")}</span><span class="wm-count">${byCountry[c].reduce((n, p) => n + (Number(p.count) || 0), 0)}</span></li>`).join("")}</ul></div>
      </div>`;
    // tooltip on hover / tap / keyboard focus
    const frame = $("#worldMap .wm-frame"), tip = frame.querySelector(".wm-tip");
    const show = (g) => {
      const fr = frame.getBoundingClientRect(), r = g.getBoundingClientRect();
      tip.textContent = g.dataset.label; tip.hidden = false;
      tip.style.left = `${r.left + r.width / 2 - fr.left}px`; tip.style.top = `${r.top - fr.top}px`;
    };
    frame.querySelectorAll(".wm-dot").forEach((g) => {
      g.addEventListener("mouseenter", () => show(g));
      g.addEventListener("focus", () => show(g));
      g.addEventListener("click", () => show(g));
      g.addEventListener("mouseleave", () => { tip.hidden = true; });
      g.addEventListener("blur", () => { tip.hidden = true; });
    });
  }

  // Local meetups (from the database, or data/meetups.json: scripts/export_meetups.py). Each one gets a registration page,
  // meetup.html?m=<date>-<university>; forms.js and the Google Apps Script build the same id.
  const slug = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "meetup";
  const meetupUni = (m) => C.communities.find((c) => c.name.ar === m.university);
  // a meetup's code: its own permanent one (set by the admin page, e.g. a second meetup on the same day gets "-2"),
  // otherwise date + university
  const meetupId = (m) => { if (m.id) return m.id; const c = meetupUni(m); return `${m.date}-${slug(c && (c.short.en || c.name.en))}`; };
  const dayOf = (d) => { const [y, mo, da] = String(d).split("-").map(Number); return new Date(y, mo - 1, da); };
  const today = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
  const meetupOpen = (m) => m.date && m.open !== false && dayOf(m.date) >= today() && beforeDeadline(m);
  const LOCALE = { ar: "ar-PS-u-nu-latn", en: "en-GB", he: "he-IL" };
  const fmtDay = (d, opts) => dayOf(d).toLocaleDateString(LOCALE[lang], opts);

  // Monthly calendar of meetups (past ones included), with a university filter and the upcoming meetups beside it
  let calMonth = null; // first day of the month on show
  let calUni = ""; // the chosen university (Arabic name), "" = all
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const byTime = (a, b) => (a.date + (a.start || "")).localeCompare(b.date + (b.start || ""));
  // meetups held by an initiative (e.g. «ملتقيات سند», made on the admin page with that place) are not local meetups
  const ownPlaces = () => new Set((C.programs || []).map((x) => x.events && x.events.from).filter(Boolean));
  const isLocal = (m) => !ownPlaces().has(m.university);
  const datedMeetups = () => (C.meetups || []).filter((m) => m.date && isLocal(m)).sort(byTime);
  // a joint meetup («جامعات شريكة» on the admin page) belongs to its host and to each partner university
  const hostsOf = (m) => [m.university].concat(m.partners || []);
  const uniMatch = (m) => !calUni || hostsOf(m).includes(calUni);
  const isPast = (m) => dayOf(m.date) < today();
  const meetupTitle = (m) => { const c = meetupUni(m); return t(m.title) || `${ui("meetupDefault")} ${c ? t(c.short) : m.university}`; };

  // «أضيفوا إلى التقويم»: Google Calendar, or an .ics file for Apple / Outlook. Times are Israel time.
  const ilTime = (date, hm) => { // the UTC moment of a date + "HH:MM" in Asia/Jerusalem
    const [y, mo, d] = date.split("-").map(Number), [h, mi] = String(hm).split(":").map(Number);
    const guess = Date.UTC(y, mo - 1, d, h, mi);
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jerusalem", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(guess)).map((x) => [x.type, x.value]));
    const asIl = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour % 24, +parts.minute);
    return new Date(guess - (asIl - guess));
  };
  const utcStamp = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  function calTimes(m) {
    if (!/^\d{1,2}:\d{2}$/.test(m.start || "")) { // no time: an all-day event
      const a = m.date.replace(/-/g, ""), n = new Date(dayOf(m.date).getTime() + 864e5);
      return { allDay: true, a, b: ymd(n).replace(/-/g, "") };
    }
    const s = ilTime(m.date, m.start);
    let e = /^\d{1,2}:\d{2}$/.test(m.end || "") ? ilTime(m.date, m.end) : new Date(s.getTime() + 2 * 36e5);
    if (e <= s) e = new Date(s.getTime() + 2 * 36e5);
    return { allDay: false, a: utcStamp(s), b: utcStamp(e) };
  }
  function addToCal(m) {
    const c = meetupUni(m), tm = calTimes(m);
    const where = [m.mode === "online" ? ui("meetupOnline") : t(m.place), c ? t(c.name) : m.university].filter(Boolean).join(", ");
    const page = new URL(`meetup?m=${meetupId(m)}`, location.href).href;
    const title = meetupTitle(m);
    const g = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${tm.a}/${tm.b}&location=${encodeURIComponent(where)}&details=${encodeURIComponent(page)}`;
    const icsEsc = (s) => String(s).replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n");
    const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//SANAD//Meetups//AR", "BEGIN:VEVENT",
      // (the old address stays in the UID on purpose: a new UID would add the event again to calendars that have it)
      `UID:${meetupId(m)}@sanad-community.github.io`, `DTSTAMP:${utcStamp(PRERENDER ? new Date(m.date + "T00:00:00Z") : new Date())}`,
      tm.allDay ? `DTSTART;VALUE=DATE:${tm.a}` : `DTSTART:${tm.a}`, tm.allDay ? `DTEND;VALUE=DATE:${tm.b}` : `DTEND:${tm.b}`,
      `SUMMARY:${icsEsc(title)}`, `LOCATION:${icsEsc(where)}`, `DESCRIPTION:${icsEsc(page)}`, `URL:${page}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    return `<details class="addcal"><summary>${icon("calendar")}<span>${esc(ui("addToCal"))}</span></summary>
      <div class="addcal-menu"><a href="${esc(g)}" target="_blank" rel="noopener">Google Calendar</a>
      <a href="data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}" download="sanad-${esc(meetupId(m))}.ics">${esc(ui("calIcs"))}</a></div></details>`;
  }

  function drawMeetupCalendar() {
    const box = $("#meetupCal");
    if (!box) return;
    const all = datedMeetups();
    const shown = all.filter(uniMatch);
    const months = (all.length ? all : [{ date: ymd(today()) }]).map((m) => dayOf(m.date)).map((d) => new Date(d.getFullYear(), d.getMonth(), 1));
    const first = months[0], last = new Date(Math.max(months[months.length - 1], new Date(today().getFullYear(), today().getMonth(), 1)));
    if (!calMonth) { // open on the next meetup's month, else the current month
      const next = all.find(meetupOpen);
      const d = next ? dayOf(next.date) : today();
      calMonth = new Date(d.getFullYear(), d.getMonth(), 1);
    }
    const y = calMonth.getFullYear(), mo = calMonth.getMonth();
    const loc = LOCALE[lang];
    const state = (m) => (meetupOpen(m) ? "open" : isPast(m) ? "past" : "closed");
    const inMonth = shown.filter((m) => { const d = dayOf(m.date); return d.getFullYear() === y && d.getMonth() === mo; });
    const byDay = {};
    inMonth.forEach((m) => { (byDay[m.date] = byDay[m.date] || []).push(m); });
    const shortOf = (u) => { const c = C.communities.find((x) => x.name.ar === u); return c ? t(c.cal || c.short) : u; }; // the calendar's shortest name («تل أبيب»)
    const short = (m) => hostsOf(m).map(shortOf).join(" + ");
    const weekdays = [...Array(7)].map((_, i) => new Date(2026, 1, 1 + i).toLocaleDateString(loc, { weekday: "short" })); // 1 Feb 2026 is a Sunday
    const lead = new Date(y, mo, 1).getDay(), days = new Date(y, mo + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < lead; i++) cells.push(`<div class="cal-cell cal-empty"></div>`);
    for (let d = 1; d <= days; d++) {
      const key = ymd(new Date(y, mo, d)), list = byDay[key] || [];
      cells.push(`<div class="cal-cell${key === ymd(today()) ? " cal-today" : ""}${list.length ? " cal-has" : ""}">
        <span class="cal-num">${d}</span>
        ${list.map((m) => state(m) === "open"
          ? `<a class="cal-ev cal-open" href="meetup?m=${esc(meetupId(m))}" title="${esc(meetupTitle(m))}">${esc(short(m))}</a>`
          : `<span class="cal-ev cal-${state(m)}" title="${esc(meetupTitle(m))}">${esc(short(m))}</span>`).join("")}
      </div>`);
    }
    const canPrev = calMonth > first, canNext = calMonth < last;
    // the university filter: every university with a local community (active or starting)
    const filterUnis = C.communities.filter((c) => c.status !== "planned" || all.some((m) => hostsOf(m).includes(c.name.ar)));
    const upcoming = shown.filter((m) => !isPast(m));
    box.innerHTML = `
      <div class="cal-head">
        <h2>${esc(ui("meetupsCalendar"))}</h2>
        <div class="cal-nav">
          <button type="button" class="cal-btn" data-cal="-1" ${canPrev ? "" : "disabled"} aria-label="${esc(ui("calPrev"))}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>
          <strong>${esc(calMonth.toLocaleDateString(loc, { month: "long", year: "numeric" }))}</strong>
          <button type="button" class="cal-btn" data-cal="1" ${canNext ? "" : "disabled"} aria-label="${esc(ui("calNext"))}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>
        </div>
      </div>
      <div class="cal-filter" role="group" aria-label="${esc(ui("programUniversities"))}">
        <button type="button" data-uni="" aria-pressed="${!calUni}">${esc(ui("calAllUnis"))}</button>
        ${filterUnis.map((c) => `<button type="button" data-uni="${esc(c.name.ar)}" aria-pressed="${calUni === c.name.ar}">${esc(t(c.short))}</button>`).join("")}
      </div>
      <div class="cal-layout">
        <aside class="cal-upcoming">
          <h3>${esc(ui("calUpcoming"))}</h3>
          ${upcoming.length ? `<div class="meetup-list">${upcoming.map((m) => meetupCard(m, state(m), true)).join("")}</div>` : `<p class="muted">${esc(ui("calNoUpcoming"))}</p>`}
        </aside>
        <div class="cal-main">
          <div class="cal-grid">${weekdays.map((w) => `<div class="cal-wd">${esc(w)}</div>`).join("")}${cells.join("")}</div>
          <div class="cal-legend"><span class="cal-key cal-open"></span>${esc(ui("calOpen"))}<span class="cal-key cal-past"></span>${esc(ui("calPast"))}</div>
        </div>
      </div>`;
  }

  // «من لقاءاتنا السابقة»: each past meetup with its date, title, university and photos (newest first),
  // then the program's general photos. Follows the university filter.
  function drawMeetupArchive(p) {
    const box = $("#meetupArchive");
    if (!box) return;
    p = p || C.programs.find((x) => x.showCommunities) || {};
    const past = datedMeetups().filter((m) => isPast(m) && uniMatch(m)).reverse();
    const c = calUni && C.communities.find((x) => x.name.ar === calUni);
    const photosOf = (m) => (m.photos || []).map((x) => (typeof x === "string" ? { src: x } : x)).filter((x) => x.src);
    const general = calUni ? [] : (p.gallery || []);
    box.hidden = !past.length && !general.length && !calUni;
    box.innerHTML = `<h2>${esc(ui("pastTitle"))}${c ? ` · ${esc(t(c.short))}` : ""}</h2>
      ${general.length ? gallery(general, "") : ""}
      ${past.length ? `<div class="past-list">${past.map((m) => {
        const ph = photosOf(m), mc = meetupUni(m);
        return `<article class="past-meetup">
          ${ph.length ? `<div class="gallery past-photos">${ph.map((it, i) => `<button type="button" class="gallery-item${i ? " past-more" : ""}" data-index="${i}" data-src="${esc(it.src)}" data-caption="${esc(t(it.caption) || meetupTitle(m))}"><img src="${esc(it.src)}" alt="${esc(t(it.caption) || meetupTitle(m))}" loading="lazy"></button>`).join("")}</div>` : ""}
          <div class="past-info">
            <p class="past-date">${esc(fmtDay(m.date, { day: "numeric", month: "long", year: "numeric" }))} · ${esc(mc ? t(mc.short) : m.university)}</p>
            <h3>${esc(meetupTitle(m))}</h3>
            ${t(m.speaker) ? `<p class="past-speaker">${esc(t(m.speaker))}</p>` : ""}
            ${m.instagram ? `<a class="past-ig" href="${esc(m.instagram)}" target="_blank" rel="noopener">${socialIcon("instagram")}<span>${esc(ui("pastOnInstagram"))}</span></a>` : ""}
          </div></article>`;
      }).join("")}</div>` : calUni ? `<p class="muted">${esc(ui("pastNoneUni"))}</p>` : ""}
`;
  }

  // the university cards: open one to see its coordinators, its upcoming meetups and a link to its past ones
  function drawUniCards() {
    const box = $("#uniCards");
    if (!box) return;
    const meetupsTeam = C.teams.find((tm) => tm.id === "meetups");
    const people = meetupsTeam ? [meetupsTeam.lead, ...meetupsTeam.members].filter(Boolean) : [];
    const all = datedMeetups();
    box.innerHTML = `<h2>${esc(ui("programUniversities"))}</h2>
      <div class="uni-cards">${C.communities.map((c) => {
        const coords = people.filter((x) => x.affiliation && (x.affiliation.ar === c.name.ar || x.affiliation.en === c.name.en));
        const next = all.filter((m) => hostsOf(m).includes(c.name.ar) && !isPast(m));
        const past = all.filter((m) => hostsOf(m).includes(c.name.ar) && isPast(m));
        return `<details class="uni-card uni-${c.status}">
          <summary><span class="uni-card-name"><strong>${esc(t(c.name))}</strong>${t(c.note) ? `<small class="uni-note">${esc(t(c.note))}</small>` : ""}</span>${badge(c.status)}<span class="uni-chev" aria-hidden="true"></span></summary>
          <div class="uni-card-body">
            ${coords.length ? `<div class="uni-row"><h4>${esc(ui("uniCoordinators"))}</h4>
              <div class="uni-people">${coords.map((x) => `<span class="uni-person">${photo(asMember(x), "avatar")}<span>${esc(t(x.name))}</span></span>`).join("")}</div></div>` : ""}
            ${c.status === "planned" || c.status === "forming" && !coords.length ? `<p><a class="card-link" href="form?f=suggestions">${esc(ui("uniStart"))}</a></p>` : ""}
            <div class="uni-row"><h4>${esc(ui("uniUpcoming"))}</h4>
              ${next.length ? `<ul class="uni-meetups">${next.map((m) => `<li><span>${esc(fmtDay(m.date, { weekday: "long", day: "numeric", month: "long" }))}</span>${meetupOpen(m) ? `<a class="btn btn-primary btn-small" href="meetup?m=${esc(meetupId(m))}">${esc(ui("meetupRegister"))}</a>` : ""}</li>`).join("")}</ul>` : `<p class="muted">${esc(ui("uniNoUpcoming"))}</p>`}</div>
            ${past.length ? `<p><button type="button" class="link" data-uni-past="${esc(c.name.ar)}">${esc(ui("uniPast"))} (${past.length})</button></p>` : ""}
          </div>
        </details>`;
      }).join("")}</div>`;
  }

  function meetupCard(m, st, withCal) {
        const c = meetupUni(m);
        const zoom = m.mode === "online" ? ui("meetupOnline") : m.mode === "hybrid" ? ui("meetupHybrid") : "";
        const where = [c ? t(c.short) : m.university, m.mode === "online" ? "" : t(m.place), zoom].filter(Boolean).join(" · ");
        return `<div class="meetup-card meetup-${st}">
          <div class="meetup-date"><strong>${esc(fmtDay(m.date, { day: "numeric" }))}</strong><span>${esc(fmtDay(m.date, { month: "short" }))}</span></div>
          <div class="meetup-info">
            <h3>${esc(t(m.title) || `${ui("meetupDefault")} ${c ? t(c.short) : m.university}`)}</h3>
            <p>${esc([fmtDay(m.date, { weekday: "long" }), [m.start, m.end].filter(Boolean).join("–")].filter(Boolean).join(" · "))}</p>
            ${where ? `<p>${esc(where)}</p>` : ""}
            ${st === "open" && m.deadline ? `<p class="meetup-deadline">${esc(ui("meetupDeadline"))} ${esc(fmtDay(m.deadline, { day: "numeric", month: "long" }))}${m.deadlineTime ? `، <span dir="ltr">${esc(m.deadlineTime)}</span>` : ""}</p>` : ""}
          </div>
          <div class="meetup-actions">
            ${st === "open" ? `<a class="btn btn-primary btn-small" href="meetup?m=${esc(meetupId(m))}">${esc(ui("meetupRegister"))}</a>`
              : `<span class="meetup-state">${esc(ui(st === "past" ? "calPast" : "calClosed"))}</span>`}
            ${withCal && st !== "past" ? addToCal(m) : ""}
          </div>
        </div>`;
  }
  // Homepage: the next open meetups, with a link to the full calendar (hidden when none is open)
  function drawUpcomingMeetups() {
    const box = $("#upcomingMeetups");
    if (!box) return;
    const open = (C.meetups || []).filter((m) => meetupOpen(m) && isLocal(m)).sort((a, b) => (a.date + (a.start || "")).localeCompare(b.date + (b.start || ""))).slice(0, 3);
    box.hidden = !open.length;
    box.innerHTML = open.length ? `<h3 class="upcoming-title">${esc(ui("upcomingMeetups"))}</h3>
      <div class="meetup-list">${open.map((m) => meetupCard(m, "open")).join("")}</div>
      <p class="upcoming-more"><a href="program-communities#meetupCal">${esc(ui("allMeetups"))} ${lang === "en" ? "→" : "←"}</a></p>` : "";
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-cal]");
    if (b && calMonth) {
      calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + Number(b.dataset.cal), 1);
      drawMeetupCalendar();
      return;
    }
    const f = e.target.closest("[data-uni]");
    if (f) { calUni = f.dataset.uni; drawMeetupCalendar(); drawMeetupArchive(); return; }
    const pastBtn = e.target.closest("[data-uni-past]");
    if (pastBtn) {
      calUni = pastBtn.dataset.uniPast; drawMeetupCalendar(); drawMeetupArchive();
      const a = $("#meetupArchive"); if (a) a.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });

  // Mosaic photo gallery; items are paths or { src, caption: {ar,en} }. Clicking opens the lightbox.
  function gallery(photos, title) {
    if (!photos || !photos.length) return "";
    const items = photos.map((p) => (typeof p === "string" ? { src: p } : p));
    return `<div class="gallery-block">
      <div class="gallery-head">
        ${title === "" ? "<span></span>" : `<h2>${esc(title || ui("galleryTitle"))}</h2>`}
        <span class="gallery-count">${items.length} ${esc(ui("photos"))}</span>
      </div>
      <div class="gallery">${items.map((it, i) => `
        <button type="button" class="gallery-item" data-index="${i}" data-src="${esc(it.src)}" data-caption="${esc(t(it.caption))}">
          <img src="${esc(it.src)}" alt="${esc(t(it.caption))}" loading="lazy">
          ${it.caption ? `<span class="gallery-caption">${esc(t(it.caption))}</span>` : ""}
        </button>`).join("")}</div>
    </div>`;
  }

  function renderTeamPage() {
    const teams = C.teams.filter((tm) => tm.lead || (tm.members || []).length || tm.showEmpty);

    set("#teamJump", teams.map((tm) => `<a href="#team-${esc(tm.id)}">${esc(t(tm.name))}</a>`).join(""));

    set("#founder", member(C.founder, ui("founder"), "member-founder"));

    // the numbers under the intro (the same counts as the home page)
    const everyone = [C.founder, ...C.teams.flatMap((tm) => [tm.lead, ...tm.members].filter(Boolean))].map(asMember)
      .filter((p, i, all) => all.findIndex((q) => q.name.en === p.name.en) === i);
    const places = new Set(everyone.map((p) => p.affiliation && p.affiliation.en).filter(Boolean));
    const working = C.teams.filter((tm) => tm.lead || tm.members.length);
    set("#teamStats", [
      [everyone.length, "statVolunteers"], [working.length, "statTeams"], [places.size, "statInstitutions"]
    ].map(([n, k]) => `<li><strong>${n}</strong> ${esc(countWord(k, n))}</li>`).join(""));

    set("#teamGroups", teams.map((tm) => {
      const n = (tm.lead ? 1 : 0) + tm.members.length;
      const openings = (tm.openings || []).filter((o) => t(o));
      return `
      <section class="team-group" id="team-${esc(tm.id)}">
        <div class="team-group-head">
          <h2>${esc(t(tm.name))}</h2>
          ${n ? `<p class="team-count">${esc(membersCount(n))}</p>` : ""}
          <p class="muted">${esc(t(tm.text))}</p>
        </div>
        ${openings.length ? `<div class="team-openings"><strong>${esc(ui("teamOpenings"))}</strong><ul>${openings.map((o) => `<li>${esc(t(o))}</li>`).join("")}</ul><a class="card-link" href="#volunteerActions">${esc(ui("ctaVolunteer"))}</a></div>` : ""}
        <div class="members">
          ${tm.lead ? member(tm.lead, leadTag(tm.lead), "member-lead") : ""}
          ${tm.members.map((m) => member(m)).join("")}
          ${`<a class="member member-empty" href="#volunteerActions"><span class="member-photo"><span class="initial">+</span></span><figcaption><span>${esc(ui("teamEmpty"))}</span></figcaption></a>`}
        </div>
      </section>`;
    }).join(""));

  }

  function renderPastVolunteers() {
    const list = C.pastVolunteers || [];
    const section = $("#past-volunteers");
    if (section) section.hidden = !list.length;
    set("#pastVolunteers", list.map((p) => `<li>
      <span class="avatar">${esc(t(p.name).charAt(0))}</span>
      <span><strong>${esc(t(p.name))}</strong>${t(p.team) ? `<small>${esc(t(p.team))}</small>` : ""}</span>
    </li>`).join(""));
  }

  function renderSpotlight() {
    const eps = (C.videos || []).filter((v) => v.video);
    // Returns { src, kind } for YouTube (video or Shorts) and Instagram links
    const embed = (url) => {
      const u = String(url || "");
      let m = u.match(/youtube\.com\/shorts\/([\w-]{6,})/);
      if (m) return { src: `https://www.youtube-nocookie.com/embed/${m[1]}`, kind: "vertical" };
      m = u.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|live\/)|youtu\.be\/)([\w-]{6,})/);
      if (m) return { src: `https://www.youtube-nocookie.com/embed/${m[1]}`, kind: "wide" };
      m = u.match(/instagram\.com\/(reel|p|tv)\/([\w-]+)/);
      if (m) return { src: `https://www.instagram.com/${m[1]}/${m[2]}/embed`, kind: "instagram" };
      return null;
    };
    const slides = eps.map((e, i) => {
      const v = embed(e.video || e.youtube || e.instagram);
      const cap = [t(e.stage), t(e.affiliation)].filter(Boolean).map(esc).join(" · ");
      const frame = v
        ? `<div class="reel-frame reel-${v.kind}"><iframe src="${esc(v.src)}" loading="lazy" scrolling="no" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen title="${esc(t(e.name) || `${ui("episode")} ${i + 1}`)}"></iframe></div>`
        : "";
      const igLink = v && v.kind === "instagram" ? ext(e.video || e.instagram, ui("watchOnInstagram"), "episode-link") : "";
      return `<figure class="episode${v ? " episode-" + v.kind : ""}" data-index="${i}">
        ${frame}
        <figcaption>
          <span class="episode-num">${esc(ui("episode"))} ${i + 1}</span>
          ${t(e.title) ? `<span class="episode-title">${esc(t(e.title))}</span>` : ""}
          ${t(e.name) ? `<strong>${esc(t(e.name))}</strong>` : ""}
          ${cap ? `<span class="episode-meta">${cap}</span>` : ""}
          ${t(e.field) || e.date ? `<span class="episode-meta">${[t(e.field), e.date ? fmtDay(e.date, { day: "numeric", month: "long", year: "numeric" }) : ""].filter(Boolean).map(esc).join(" · ")}</span>` : ""}
          ${igLink}
        </figcaption>
      </figure>`;
    });
    set("#episodes", eps.length
      ? `<div class="reel-carousel">
          <div class="rc-track">${slides.join("")}</div>
          ${eps.length > 1 ? `
          <button type="button" class="rc-btn rc-prev" aria-label="${esc(ui("previous"))}">‹</button>
          <button type="button" class="rc-btn rc-next" aria-label="${esc(ui("next"))}">›</button>
          <div class="rc-nav">
            <div class="rc-dots">${eps.map((_, i) => `<button type="button" class="rc-dot" data-index="${i}" aria-label="${esc(ui("episode"))} ${i + 1}"></button>`).join("")}</div>
            <span class="rc-counter"></span>
          </div>` : ""}
        </div>`
      : `<div class="empty"><p>${esc(ui("spotlightEmpty"))}</p>${ext(C.links.instagram, ui("spotlightWatch"), "btn btn-small btn-primary")}</div>`);
  }

  // Reel carousel: centre one slide at a time; arrows, dots and swipe move between slides
  function initCarousels() {
    document.querySelectorAll(".reel-carousel").forEach((root) => {
      const track = root.querySelector(".rc-track");
      const slides = [...track.querySelectorAll(".episode")];
      let active = 0;
      const mark = (i) => {
        active = i;
        slides.forEach((s, j) => s.classList.toggle("is-active", j === i));
        root.querySelectorAll(".rc-dot").forEach((d, j) => d.setAttribute("aria-current", j === i ? "true" : "false"));
        const counter = root.querySelector(".rc-counter");
        if (counter) counter.textContent = `${i + 1} ${ui("of")} ${slides.length}`;
        const prev = root.querySelector(".rc-prev"), next = root.querySelector(".rc-next");
        if (prev) prev.disabled = i === 0;
        if (next) next.disabled = i === slides.length - 1;
      };
      const goTo = (i) => {
        i = Math.max(0, Math.min(slides.length - 1, i));
        const s = slides[i];
        track.scrollTo({ left: track.scrollLeft + (s.getBoundingClientRect().left + s.offsetWidth / 2) - (track.getBoundingClientRect().left + track.clientWidth / 2), behavior: "smooth" });
        mark(i);
      };
      // the slide nearest the track's centre is the active one
      let raf;
      track.addEventListener("scroll", () => {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => {
          const mid = track.getBoundingClientRect().left + track.clientWidth / 2;
          let best = 0, bestD = Infinity;
          slides.forEach((s, j) => {
            const r = s.getBoundingClientRect();
            const d = Math.abs(r.left + r.width / 2 - mid);
            if (d < bestD) { bestD = d; best = j; }
          });
          if (best !== active) mark(best);
        });
      });
      root.querySelector(".rc-prev")?.addEventListener("click", () => goTo(active - 1));
      root.querySelector(".rc-next")?.addEventListener("click", () => goTo(active + 1));
      root.querySelectorAll(".rc-dot").forEach((d) => d.addEventListener("click", () => goTo(+d.dataset.index)));
      // clicking a side slide brings it to the centre
      slides.forEach((s, j) => s.addEventListener("click", (e) => { if (j !== active && !e.target.closest("a")) { e.preventDefault(); goTo(j); } }));
      mark(0);
    });
  }

  function renderShared() {
    const L = C.links;
    const b = buttons();
    set("#joinActions", b.join + b.whatsapp + b.ig + b.mail);
    set("#volunteerActions", L.volunteerForm ? ext(L.volunteerForm, ui("volunteerCta"), "btn btn-primary") + b.mail : b.join + b.mail);

    const channels = [
      L.instagram && { k: "instagram", href: L.instagram, label: "Instagram", handle: "@we.are.sanad" },
      L.linkedin && { k: "linkedin", href: L.linkedin, label: "LinkedIn", handle: "SANAD Community" },
      L.youtube && { k: "youtube", href: L.youtube, label: "YouTube", handle: "SANAD" },
      L.email && { k: "email", href: "mailto:" + L.email, label: "Email", handle: L.email }
    ].filter(Boolean);
    const link = (c, inner, cls) => `<a class="${cls}" href="${esc(c.href)}"${c.k === "email" ? "" : ' target="_blank" rel="noopener"'}>${inner}</a>`;
    const COPY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>';
    set("#findUs", channels.map((c) => {
      const inner = `${socialIcon(c.k)}<span><strong>${esc(c.label)}</strong><small>${esc(c.handle)}</small></span>`;
      // Email card gets a copy button next to the mailto link (a button can't sit inside a link)
      if (c.k === "email") return `<div class="find-card find-card-email">
          ${link(c, inner, "find-card-main")}
          <button type="button" class="copy-btn" data-copy="${esc(L.email)}" aria-label="${esc(ui("copyEmail"))}" title="${esc(ui("copyEmail"))}">${COPY}<span class="copy-label">${esc(ui("copy"))}</span></button>
        </div>`;
      return link(c, inner, "find-card");
    }).join(""));
    set("#social", channels.map((c) => link(c, `${socialIcon(c.k)}<span>${esc(c.label)}</span>`, "social-link")).join(""));
  }

  function render() {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "en" ? "ltr" : "rtl";
    // language switch: one button (globe + the current language) that opens a short list of all three
    document.querySelectorAll(".lang-switch").forEach((box) => {
      const globe = `<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/></svg>`;
      box.innerHTML = `<button class="lang lang-toggle" type="button" aria-haspopup="true" aria-expanded="false" title="Language · اللغة · שפה">${globe}<span lang="${lang}">${LANGS[lang]}</span><svg class="lang-caret" viewBox="0 0 24 24" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></button>`
        + `<ul class="lang-menu" role="menu" hidden>${Object.keys(LANGS).map((l) => `<li role="none"><button type="button" role="menuitemradio" aria-checked="${l === lang}" data-lang="${l}" lang="${l}">${LANGS[l]}</button></li>`).join("")}</ul>`;
    });
    document.querySelectorAll("[data-t]").forEach((el) => { el.textContent = ui(el.dataset.t); });
    // member directory: a stored sign-in means «دخول» becomes «ملفي»
    let signedIn = false;
    try { signedIn = Object.keys(localStorage).some((k) => /^sb-.+-auth-token$/.test(k)); } catch (e) {}
    document.querySelectorAll(".nav-signin").forEach((a) => { a.textContent = ui(signedIn ? "navMyProfile" : "navSignIn"); a.classList.toggle("is-in", signedIn); });
    // logos in the page's language: stacked on the homepage (logo.svg / logo-en.svg),
    // horizontal in the header and footer (logo-h-ar.svg / logo-h-en.svg / logo-h-he.svg)
    document.querySelectorAll("img.hero-logo, img.footer-logo, img.brand-logo-h").forEach((img) => {
      const wide = img.classList.contains("footer-logo") || img.classList.contains("brand-logo-h");
      img.src = `images/brand/${wide ? `logo-h-${lang}` : { ar: "logo", en: "logo-en", he: "logo-he" }[lang]}.svg`;
      img.alt = { ar: "مجتمع سند للباحثات والباحثين — SANAD", en: "Sanad Community for Researchers — SANAD", he: "קהילת סנד לחוקרות ולחוקרים — SANAD" }[lang];
      const size = { ar: [399, 609], en: [454, 614], he: [401, 623] }[lang];
      if (img.hasAttribute("width")) { img.width = size[0]; img.height = size[1]; }
    });
    renderHome();
    renderWorldMap();
    renderTeamPage();
    renderPastVolunteers();
    renderPrograms(); // before renderSpotlight: the program page creates #episodes
    renderSpotlight();
    initCarousels();
    renderShared();
  }

  const closeLangMenus = (except) => document.querySelectorAll(".lang-switch").forEach((box) => {
    if (box === except) return;
    const menu = box.querySelector(".lang-menu");
    if (menu) menu.hidden = true;
    box.querySelector(".lang-toggle")?.setAttribute("aria-expanded", "false");
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const open = document.querySelector(".lang-switch .lang-menu:not([hidden])");
    if (!open) return;
    closeLangMenus();
    open.closest(".lang-switch").querySelector(".lang-toggle")?.focus();
  });
  document.addEventListener("click", (e) => {
    const toggle = e.target.closest(".lang-toggle");
    if (toggle) {
      const box = toggle.closest(".lang-switch"), menu = box.querySelector(".lang-menu");
      closeLangMenus(box);
      menu.hidden = !menu.hidden;
      toggle.setAttribute("aria-expanded", String(!menu.hidden));
      if (!menu.hidden) menu.querySelector('[aria-checked="true"]')?.focus();
      return;
    }
    const btn = e.target.closest(".lang-switch [data-lang]");
    if (!btn) { closeLangMenus(); return; }
    if (btn.dataset.lang === lang) { closeLangMenus(); return; }
    lang = btn.dataset.lang;
    try { localStorage.setItem("sanad-lang", lang); } catch (e) {}
    render();
    updateThemeButton();
    document.dispatchEvent(new CustomEvent("sanad:lang"));
  });

  // Embedded Google Form in a dialog (announcement boxes with an "embed" link)
  const formDialog = document.createElement("dialog");
  formDialog.className = "form-dialog";
  formDialog.innerHTML = `<div class="fd-head"><strong class="fd-title"></strong><a class="fd-ext" target="_blank" rel="noopener"></a><button type="button" class="fd-close">×</button></div><iframe title=""></iframe>`;
  document.body.appendChild(formDialog);
  document.addEventListener("click", (e) => {
    const btn = e.target.closest(".form-open");
    if (btn) {
      formDialog.querySelector(".fd-title").textContent = btn.dataset.title;
      const extLink = formDialog.querySelector(".fd-ext");
      extLink.hidden = !btn.dataset.link;
      extLink.href = btn.dataset.link || "#";
      extLink.textContent = ui("openInGoogle") + " ↗";
      formDialog.querySelector(".fd-close").setAttribute("aria-label", ui("close"));
      const frame = formDialog.querySelector("iframe");
      frame.title = btn.dataset.title;
      if (frame.src !== btn.dataset.embed) frame.src = btn.dataset.embed;
      formDialog.showModal();
    } else if (e.target === formDialog || e.target.classList.contains("fd-close")) formDialog.close();
  });

  // Lightbox for gallery photos, with previous/next
  const lightbox = document.createElement("dialog");
  lightbox.className = "lightbox";
  lightbox.innerHTML = `<figure><img alt=""><figcaption></figcaption></figure>
    <button type="button" class="lb-btn lb-close">×</button>
    <button type="button" class="lb-btn lb-prev">‹</button>
    <button type="button" class="lb-btn lb-next">›</button>
    <span class="lb-counter"></span>`;
  document.body.appendChild(lightbox);
  let lbItems = [], lbIndex = 0;
  function showPhoto(i) {
    lbIndex = (i + lbItems.length) % lbItems.length;
    const it = lbItems[lbIndex];
    const img = lightbox.querySelector("img");
    img.classList.remove("lb-in"); void img.offsetWidth; img.classList.add("lb-in");
    img.src = it.dataset.src;
    lightbox.querySelector("figcaption").textContent = it.dataset.caption || "";
    lightbox.querySelector(".lb-counter").textContent = `${lbIndex + 1} ${ui("of")} ${lbItems.length}`;
    const multi = lbItems.length > 1;
    lightbox.querySelector(".lb-prev").hidden = !multi;
    lightbox.querySelector(".lb-next").hidden = !multi;
  }
  // In RTL the "next" arrow sits on the left, so visual direction follows reading direction
  const step = (dir) => showPhoto(lbIndex + dir);
  document.addEventListener("click", (e) => {
    const item = e.target.closest(".gallery-item");
    if (item) {
      lbItems = [...item.closest(".gallery, .announce-poster").querySelectorAll(".gallery-item")];
      lightbox.querySelector(".lb-close").setAttribute("aria-label", ui("close"));
      showPhoto(+item.dataset.index);
      lightbox.showModal();
    } else if (e.target === lightbox || e.target.classList.contains("lb-close")) lightbox.close();
    else if (e.target.classList.contains("lb-next")) step(1);
    else if (e.target.classList.contains("lb-prev")) step(-1);
  });
  lightbox.addEventListener("keydown", (e) => {
    const rtl = document.documentElement.dir === "rtl";
    if (e.key === "ArrowLeft") step(rtl ? 1 : -1);
    if (e.key === "ArrowRight") step(rtl ? -1 : 1);
  });

  // Copy buttons (e.g. the email address)
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; }
    catch (e) {
      // fallback for pages opened as local files
      const ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch (err) {}
      ta.remove();
      return ok;
    }
  }
  document.addEventListener("click", async (e) => {
    const btn = e.target.closest(".copy-btn");
    if (!btn) return;
    const ok = await copyText(btn.dataset.copy);
    const label = btn.querySelector(".copy-label");
    label.textContent = ui(ok ? "copied" : "copyFailed");
    btn.classList.toggle("is-copied", ok);
    clearTimeout(btn._t);
    btn._t = setTimeout(() => { label.textContent = ui("copy"); btn.classList.remove("is-copied"); }, 2000);
  });

  // Homepage popup promoting a program; shown once per visitor (per announcement title)
  function initPopup() {
    const cfg = C.popup;
    if (!cfg || !cfg.enabled || !document.querySelector(".hero")) return;
    const p = C.programs.find((x) => x.id === cfg.program);
    const an = p && (p.announcements || []).find((x) => !x.closed); // (a closed cohort is not advertised)
    if (!an) return;
    // Shown on up to maxShows visits; clicking through to the program stops it for good
    const key = "sanad-popup-" + (an.title && an.title.en || p.id);
    const max = cfg.maxShows || 5;
    let shown = 0;
    try { shown = parseInt(localStorage.getItem(key) || "0", 10) || 0; } catch (e) {}
    if (shown >= max) return;
    try { localStorage.setItem(key, String(shown + 1)); } catch (e) {}
    const box = document.createElement("aside");
    box.className = "promo";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-live", "polite");
    const dismiss = (forGood) => {
      box.classList.remove("is-open");
      if (forGood) try { localStorage.setItem(key, String(max)); } catch (e) {}
      setTimeout(() => box.remove(), 400);
    };
    const draw = () => {
      box.setAttribute("aria-label", t(an.title));
      box.innerHTML = `
        ${an.poster ? `<img class="promo-poster" src="${esc(an.poster)}" alt="">` : ""}
        <div class="promo-body">
          ${t(an.badge) ? `<span class="announce-badge"><span class="pulse" aria-hidden="true"></span>${esc(t(an.badge))}</span>` : ""}
          <strong>${esc(t(an.title))}</strong>
          <div class="promo-actions">
            ${an.link ? ext(an.link, t(an.label), "btn btn-primary btn-small promo-go") : ""}
            <a class="promo-more" href="program-${esc(p.id)}">${esc(ui("popupDetails"))}</a>
          </div>
        </div>
        <button type="button" class="promo-close" aria-label="${esc(ui("close"))}">×</button>`;
    };
    draw();
    box.addEventListener("click", (e) => {
      if (e.target.closest(".promo-go, .promo-more")) dismiss(true);
      else if (e.target.closest(".promo-close")) dismiss(false);
    });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && box.isConnected) dismiss(false); });
    document.addEventListener("sanad:lang", () => box.isConnected && draw());
    document.body.appendChild(box);
    // phones: only once the visitor has scrolled past the first screen (so it doesn't cover the opening)
    const open = () => box.isConnected && box.classList.add("is-open");
    if (window.matchMedia("(max-width: 600px)").matches) {
      const onScroll = () => { if (window.scrollY > window.innerHeight * 0.8) { window.removeEventListener("scroll", onScroll); setTimeout(open, 600); } };
      window.addEventListener("scroll", onScroll, { passive: true });
    } else setTimeout(open, (cfg.delaySeconds || 3) * 1000);
  }

  // Floating light/dark toggle; follows the system setting until the visitor picks a theme
  const MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
  const SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  const themeBtn = document.createElement("button");
  themeBtn.type = "button";
  themeBtn.className = "theme-toggle";
  document.body.appendChild(themeBtn);
  const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
  const isDark = () => (document.documentElement.dataset.theme ? document.documentElement.dataset.theme === "dark" : darkQuery.matches);
  function updateThemeButton() {
    const dark = isDark();
    themeBtn.innerHTML = dark ? SUN : MOON;
    const label = ui(dark ? "lightMode" : "darkMode");
    themeBtn.setAttribute("aria-label", label);
    themeBtn.title = label;
  }
  themeBtn.addEventListener("click", () => {
    const next = isDark() ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("sanad-theme", next); } catch (e) {}
    updateThemeButton();
  });
  darkQuery.addEventListener("change", updateThemeButton);

  const toggle = document.querySelector(".menu-toggle");
  const nav = document.getElementById("nav");
  toggle.addEventListener("click", () => {
    const open = nav.classList.toggle("open");
    toggle.setAttribute("aria-expanded", open);
  });
  nav.addEventListener("click", (e) => {
    if (e.target.tagName === "A") { nav.classList.remove("open"); toggle.setAttribute("aria-expanded", false); }
  });

  render();
  updateThemeButton();
  initPopup();

  // Sections are filled after the data loads, so the browser's own jump to
  // #faq (etc.) lands too early when arriving from another page. Redo it, and
  // keep it aligned while images and embeds load, until the visitor scrolls.
  const hashTarget = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (hashTarget) {
    const align = () => hashTarget.scrollIntoView({ behavior: "instant" });
    const ro = new ResizeObserver(align);
    const stop = () => { ro.disconnect(); ["wheel", "touchstart", "keydown", "mousedown"].forEach((ev) => removeEventListener(ev, stop)); };
    ["wheel", "touchstart", "keydown", "mousedown"].forEach((ev) => addEventListener(ev, stop, { passive: true }));
    ro.observe(document.body);
    requestAnimationFrame(align);
    setTimeout(stop, 4000);
  }
})();
