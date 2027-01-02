/*
  Forms in the site's design (join, meetup registration, contact «تواصلوا معنا», and drafts by link).
  Answers are sent straight to the matching Google Form (and its Google Sheet). The contact form also keeps a
  copy in SANAD's database for the admin page (its "saveTo"); the meetup and join answers reach the database
  through their Apps Scripts.

  The questions come from data/forms/<key>.json, which scripts/sync_forms.py refreshes daily from the
  live Google Forms, so changes made in Google Forms reach the site by themselves.
  English and Hebrew labels, hints and page texts live in data/forms/i18n.json (editable in Pages CMS);
  a question without an English label is shown in Arabic.
  If a form uses a question type this page can't show, the embedded Google Form is shown instead.
  Which form a page shows: <div id="siteForm" data-form="join"> or form?f=suggestions

  Local meetups (meetup?m=<id>) use ONE Google Form for every meetup. The meetup itself comes from
  data/meetups.json: its details are shown above the form, the question titled «رمز اللقاء» is filled
  with the meetup's id automatically, and the food question («الطعام») offers that meetup's food options.
*/
// Each university can have meetup defaults (data/meetup-defaults.json, «⚙️ إعدادات الجامعات» on the admin page):
// anything a meetup leaves empty (or set to "default") is taken from its university's defaults.
// The same rule is in forms.js and the Apps Script (Code.gs).
// (named apart from app.js's israelNow / beforeDeadline: pages that load both files share one global scope)
// now in Israel as "YYYY-MM-DDTHH:MM", to compare with a registration deadline (its day + its time, 23:59 if none)
const formsIsraelNow = () => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit",
  day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`; };
const formsBeforeDeadline = (m) => !m.deadline || formsIsraelNow() <= `${String(m.deadline).slice(0, 10)}T${m.deadlineTime || "23:59"}`;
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
  // a Google «Other: ___» option ("other": true from the sync): Google takes __other_option__ plus the text
  const OTHER_VALUE = "__other_option__";
  const otherChoice = (f, type, name) => !f.other ? "" : `<label class="jf-choice jf-other"><input type="${type}" name="${name}" value="${OTHER_VALUE}"><span ${da(OTHER_LABEL)}>${esc(L(OTHER_LABEL))}</span>
    <input type="text" class="jf-other-text" data-for="${f.id}" maxlength="200" aria-label="${esc(L(OTHER_LABEL))}"></label>`;
  const OTHER_LABEL = { ar: "أخرى:", en: "Other:", he: "אחר:" };
  const OTHER_PICK = { ar: "أخرى…", en: "Other…", he: "אחר…" }, OTHER_WRITE = { ar: "اكتبوا هنا", en: "Write here", he: "כתבו כאן" };
  const TEXT = {
    progress: { ar: "اكتمال الاستمارة", en: "Form completed", he: "השלמת הטופס" },
    optional: { ar: "اختياري", en: "Optional", he: "לא חובה" },
    choose: { ar: "اختاروا…", en: "Choose…", he: "בחרו…" },
    submit: { ar: "إرسال", en: "Submit", he: "שליחה" },
    sending: { ar: "جارٍ الإرسال…", en: "Sending…", he: "שולח…" },
    errOneOf: { ar: "عبّوا رابطًا واحدًا على الأقل من هذه الروابط", en: "Please fill in at least one of these links", he: "נא למלא לפחות קישור אחד מאלה" },
    errRequired: { ar: "يرجى تعبئة هذا الحقل", en: "Please fill in this field", he: "נא למלא את השדה הזה" },
    errEmail: { ar: "يرجى كتابة بريد إلكتروني صحيح", en: "Please enter a valid email", he: "נא לכתוב כתובת מייל תקינה" },
    errPhone: { ar: "يرجى كتابة رقم هاتف صحيح", en: "Please enter a valid phone number", he: "נא לכתוב מספר טלפון תקין" },
    confirmEmail: { ar: "أعيدوا كتابة البريد الإلكتروني للتأكيد", en: "Type the email again to confirm", he: "הקלידו שוב את המייל לאימות" },
    confirmPhone: { ar: "أعيدوا كتابة رقم الهاتف للتأكيد", en: "Type the phone number again to confirm", he: "הקלידו שוב את מספר הטלפון לאימות" },
    errMismatchEmail: { ar: "البريدان غير متطابقين", en: "The two emails don't match", he: "שתי כתובות המייל לא תואמות" },
    errMismatchPhone: { ar: "الرقمان غير متطابقين", en: "The two numbers don't match", he: "שני המספרים לא תואמים" },
    match: { ar: "✓ متطابق", en: "✓ Match", he: "✓ תואם" },
    noPaste: { ar: "اكتبوه بأنفسكم بدل اللصق، حتى نتأكّد أنه صحيح.", en: "Please type it yourself instead of pasting, so we know it's right.", he: "נא להקליד בעצמכם במקום להדביק, כדי לוודא שהוא נכון." },
    errYear: { ar: "يرجى كتابة سنة صحيحة (مثلًا 1998)", en: "Please enter a valid year (e.g. 1998)", he: "נא לכתוב שנה תקינה (למשל 1998)" },
    townSearch: { ar: "ابحثوا عن البلدة…", en: "Search for the town…", he: "חפשו את היישוב…" },
    townOtherName: { ar: "اكتبوا اسم البلدة", en: "Type the town's name", he: "כתבו את שם היישוב" },
    fieldSearch: { ar: "ابحثوا عن المجال أو اختاروه من القائمة…", en: "Search for the field or pick it from the list…", he: "חפשו את התחום או בחרו מהרשימה…" },
    fieldOtherName: { ar: "اكتبوا المجال", en: "Type the field", he: "כתבו את התחום" },
    specSearch: { ar: "ابحثوا عن التخصص…", en: "Search for the specialization…", he: "חפשו את ההתמחות…" },
    specOtherName: { ar: "اكتبوا التخصص", en: "Type the specialization", he: "כתבו את ההתמחות" },
    listOther: { ar: "آخر (ليس في القائمة)", en: "Other (not in the list)", he: "אחר (לא ברשימה)" },
    listNone: { ar: "لم نجد شيئًا بهذا الاسم", en: "Nothing by that name", he: "לא נמצא דבר בשם הזה" },
    errList: { ar: "اختاروا من القائمة، أو اختاروا «آخر» واكتبوه", en: "Choose from the list, or choose «Other» and type it", he: "בחרו מהרשימה, או בחרו «אחר» וכתבו" },
    errEnglish: { ar: "يرجى الكتابة بالإنجليزية", en: "Please write in English", he: "נא לכתוב באנגלית" },
    errArabic: { ar: "يرجى الكتابة بالعربية", en: "Please write in Arabic", he: "נא לכתוב בערבית" },
    errHebrew: { ar: "يرجى الكتابة بالعبرية", en: "Please write in Hebrew", he: "נא לכתוב בעברית" },
    kwAdd: { ar: "e.g. Molecular Biology", en: "e.g. Molecular Biology", he: "e.g. Molecular Biology" },
    kwNew: { ar: "إضافة «%s»", en: "Add “%s”", he: "הוספת „%s”" },
    kwRemove: { ar: "إزالة", en: "Remove", he: "הסרה" },
    kwMax: { ar: "وصلتم إلى الحدّ الأقصى", en: "That's the most you can add", he: "הגעתם למקסימום" },
    errDate: { ar: "يرجى اختيار تاريخ صحيح", en: "Please choose a valid date", he: "נא לבחור תאריך תקין" },
    errSendRetry: { ar: "تعذّر الإرسال. يرجى المحاولة مجددًا.", en: "Couldn't send. Please try again.", he: "השליחה נכשלה. נא לנסות שוב." },
    errSend: { ar: "تعذّر الإرسال. يمكنكم المحاولة مجددًا أو استخدام نموذج Google.", en: "Couldn't send. Please try again or use the Google Form.", he: "השליחה נכשלה. אפשר לנסות שוב או להשתמש בטופס של Google." },
    doneTitle: { ar: "شكرًا لكم! 💚", en: "Thank you! 💚", he: "תודה! 💚" },
    doneHome: { ar: "العودة إلى الرئيسية", en: "Back to home", he: "חזרה לעמוד הבית" },
    privacy: { ar: "تُرسل الإجابات مباشرة إلى نموذج Google الخاص بمجتمع سند، ولا يحفظ الموقع أي معلومات.", en: "Answers go directly to SANAD's Google Form; the website stores nothing.", he: "התשובות נשלחות ישירות לטופס Google של קהילת סנד, והאתר לא שומר שום מידע." },
    privacyPage: { ar: "صفحة الخصوصية", en: "Privacy page", he: "דף הפרטיות" },
    privacyRead: { ar: "اقرأوا صفحة الخصوصية ↗", en: "Read the privacy page ↗", he: "לקריאת דף הפרטיות ↗" },
    google: { ar: "تفضّلون نموذج Google؟", en: "Prefer the Google Form?", he: "מעדיפים את טופס Google?" },
    memberFilled: { ar: "عبّأنا تفاصيلكم من حسابكم في سند. تأكّدوا منها قبل الإرسال.", en: "We filled in your details from your SANAD account. Please check them before sending.", he: "מילאנו את הפרטים שלכם מהחשבון שלכם בסנד. בדקו אותם לפני השליחה." },
    memberSignIn: { ar: "أعضاء في سند؟ ادخلوا إلى حسابكم لتُعبَّأ تفاصيلكم تلقائيًا.", en: "A SANAD member? Sign in and your details are filled in for you.", he: "חברים בסנד? התחברו והפרטים שלכם ימולאו אוטומטית." },
    memberSignInBtn: { ar: "الدخول", en: "Sign in", he: "התחברות" },
    memberClear: { ar: "مسح التفاصيل لتسجيل شخص آخر", en: "Clear to register someone else", he: "ניקוי לרישום של מישהו אחר" },
    notFound: { ar: "لم نجد هذا النموذج.", en: "We couldn't find this form.", he: "לא מצאנו את הטופס הזה." },
    meetupClosed: { ar: "التسجيل لهذا اللقاء مغلق أو أن اللقاء غير موجود.", en: "Registration for this meetup is closed, or the meetup doesn't exist.", he: "ההרשמה למפגש הזה סגורה, או שהמפגש לא קיים." },
    meetupOthers: { ar: "اللقاءات المفتوحة للتسجيل:", en: "Meetups open for registration:", he: "מפגשים פתוחים להרשמה:" },
    meetupNone: { ar: "تابعونا على إنستغرام وواتساب لمعرفة موعد اللقاء القادم.", en: "Follow us on Instagram and WhatsApp to hear about the next meetup.", he: "עקבו אחרינו באינסטגרם ובוואטסאפ כדי לדעת מתי המפגש הבא." },
    meetupDefault: { ar: "لقاء سند المحلي –", en: "SANAD local meetup –", he: "מפגש סנד מקומי –" },
    when: { ar: "الموعد", en: "When", he: "מתי" },
    where: { ar: "المكان", en: "Where", he: "איפה" },
    zoomOnly: { ar: "عبر Zoom (يصلكم الرابط بالبريد بعد التسجيل)", en: "On Zoom (the link is emailed to you after registering)", he: "בזום (הקישור יישלח אליכם במייל אחרי ההרשמה)" },
    zoomToo: { ar: "أو عبر Zoom (يصلكم الرابط بالبريد بعد التسجيل)", en: "or on Zoom (the link is emailed to you after registering)", he: "או בזום (הקישור יישלח אליכם במייל אחרי ההרשמה)" },
    deadline: { ar: "التسجيل حتى", en: "Register by", he: "הרשמה עד" },
    addCal: { ar: "أضيفوا إلى التقويم", en: "Add to calendar", he: "הוסיפו ליומן" },
    fee: { ar: "الرسوم", en: "Fee", he: "עלות" },
    payNow: { ar: "للدفع", en: "Pay here", he: "לתשלום" },
    notMember: { ar: "لستم أعضاء في مجتمع سند بعد؟ التسجيل للقاء لا يجعلكم أعضاء. انضمّوا عبر استمارة الانضمام لتصلكم أخبار المجتمع وتنضمّوا إلى مجموعاته.", en: "Not a SANAD member yet? Registering for a meetup doesn't make you a member. Join through the join form to get the community's news and join its groups.", he: "עוד לא חברים בסנד? ההרשמה למפגש לא הופכת אתכם לחברים. הצטרפו דרך טופס ההצטרפות כדי לקבל את החדשות של הקהילה ולהצטרף לקבוצות שלה." },
    joinBtn: { ar: "الانضمام إلى سند", en: "Join SANAD", he: "הצטרפות לסנד" },
    preview: { ar: "نسخة تجريبية للنقاش: لا تُرسَل الإجابات إلى أي مكان.", en: "Draft for discussion: answers are not sent anywhere.", he: "טיוטה לדיון: התשובות לא נשלחות לשום מקום." },
    meetupPreview: { ar: "معاينة للمنظّمين: هكذا تبدو صفحة التسجيل. لا يُرسَل أي تسجيل من هنا.", en: "Organisers' preview: this is how the registration page looks. Nothing is sent from here.", he: "תצוגה מקדימה למארגנים: כך נראה עמוד ההרשמה. שום הרשמה לא נשלחת מכאן." },
    meetupPreviewNo: { ar: "المعاينة للمنظّمين فقط. ادخلوا إلى صفحة الإدارة ثم افتحوا المعاينة منها.", en: "The preview is for organisers only. Sign in on the admin page and open it from there.", he: "התצוגה המקדימה למארגנים בלבד. היכנסו לעמוד הניהול ופתחו אותה משם." },
    previewDone: { ar: "هذه نسخة تجريبية، لذلك لم تُرسَل الإجابات. هكذا ستبدو الرسالة بعد الإرسال.", en: "This is a draft, so nothing was sent. This is what people will see after submitting.", he: "זו טיוטה, ולכן שום דבר לא נשלח. כך ייראה המסך אחרי השליחה." },
    payNote: { ar: "يكتمل تسجيلكم بعد الدفع.", en: "Your registration is complete once you pay.", he: "ההרשמה שלכם תושלם אחרי התשלום." },
  };

  const root = document.getElementById("siteForm");
  if (!root) return;
  const key = root.dataset.form || new URLSearchParams(location.search).get("f");
  const lang = () => (["en", "he"].includes(document.documentElement.lang) ? document.documentElement.lang : "ar");
  // Hebrew falls back to English, then Arabic
  const L = (o) => { const l = lang(); return o[l] || (l !== "ar" && o.en) || o.ar; };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // bilingual text node: swapped in place when the language changes, so typed answers are kept
  const da = (o) => `data-ar="${esc(o.ar || "")}" data-en="${esc(o.en || "")}" data-he="${esc(o.he || "")}"`;
  const bi = (o) => `<span ${da(o)}>${esc(L(o))}</span>`;
  const relabel = () => document.querySelectorAll("#siteForm [data-ar], .form-hero [data-ar], title[data-ar]").forEach((el) => { const l = lang(); el.textContent = el.dataset[l] || (l !== "ar" && el.dataset.en) || el.dataset.ar; });
  const replace = () => {
    const l = lang(), cap = l[0].toUpperCase() + l[1];
    document.querySelectorAll("#siteForm [data-ph-ar]").forEach((el) => { el.placeholder = el.dataset["ph" + cap] || el.dataset.phAr; });
    document.querySelectorAll("#siteForm [data-lbl-ar]").forEach((el) => { el.label = el.dataset["lbl" + cap] || el.dataset.lblAr; });
  };
  new MutationObserver(() => { relabel(); replace(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  const ph = (o) => `placeholder="${esc(L(o))}" data-ph-ar="${esc(o.ar)}" data-ph-en="${esc(o.en)}" data-ph-he="${esc(o.he)}"`;

  // «سندك» registration is closed and its Google Forms are no longer used: old links to them say so
  if (key === "mentee" || key === "mentor") {
    const title = { ar: "التسجيل لـ«سندك» مغلق حاليًا", en: "Sanadak registration is closed for now", he: "ההרשמה ל«סנדך» סגורה כרגע" };
    const hero = document.getElementById("formTitle");
    if (hero) hero.innerHTML = bi(title);
    root.innerHTML = `<p class="lead">${bi({ ar: "اكتمل التسجيل للفوج الأول من برنامج الإرشاد «سندك»، وسنعلن عن موعد الفوج القادم في مجتمع سند.",
        en: "Registration for Sanadak's first cohort is complete. We'll announce the next cohort in the SANAD community.",
        he: "ההרשמה למחזור הראשון של «סנדך» הושלמה. נודיע על המחזור הבא בקהילת סנד." })}</p>
      <div class="actions"><a class="btn btn-primary" href="program-mentorship">${bi({ ar: "عن برنامج «سندك»", en: "About Sanadak", he: "על «סנדך»" })}</a>
        <a class="btn btn-ghost" href="join">${bi({ ar: "انضمّوا إلى مجتمع سند", en: "Join the SANAD community", he: "הצטרפו לקהילת סנד" })}</a></div>`;
    return;
  }

  // Build the form from the synced Google Form + translations
  let F;
  try {
    const [synced, i18n] = await Promise.all([`data/forms/${key}.json`, "data/forms/i18n.json"].map((u) => fetch(u, { cache: "no-cache" }).then((r) => {
      if (!r.ok) throw new Error(u);
      return r.json();
    })));
    const tr = (i18n.forms || []).find((x) => x.key === key) || {};
    const trFields = Object.fromEntries((tr.fields || []).map((f) => [f.id, f]));
    const pair = (o, fallbackAr) => ({ ar: (o && o.ar) || fallbackAr || (o && o.en) || "", en: (o && o.en) || (o && o.ar) || fallbackAr || "", he: (o && o.he) || "" });
    const tidy = (v) => String(v).replace(/\\/g, "/").replace(/\s+/g, " ").trim();
    F = {
      ...synced,
      kicker: pair(tr.kicker || synced.kicker), title: pair(tr.title || synced.title), intro: pair(tr.intro || synced.intro), done: pair(tr.done || synced.done), doneTitle: tr.doneTitle || synced.doneTitle,
      groups: synced.groups.map((g, gi) => ({
        ...pair((tr.groups || [])[gi] || (g.title && typeof g.title === "object" ? g.title : null), typeof g.title === "string" ? g.title : ((tr.groups || [])[gi] || {}).ar),
        gid: g.id, next: g.next,
        text: (((tr.groupTexts || [])[gi]) || (g.text ? { ar: g.text, en: g.text } : null)), // a section's description
        fields: g.fields.map((f) => {
          const x = trFields[f.id] || {};
          const opts = Object.fromEntries((x.options || []).map((o) => [o.value, o]));
          return {
            ...f, ar: x.ar || f.label, en: x.en || f.en || f.label, he: x.he || f.he || "",
            hint: x.hint || (f.hint ? (typeof f.hint === "object" ? f.hint : { ar: f.hint, en: f.hint }) : null),
            showIf: x.showIf || f.showIf, wide: x.wide || f.wide, once: x.once || f.once, type: x.type || f.type, // (i18n may turn a short Google answer into a bigger box: "type": "textarea")
            // an option is a plain value, or { value, en, he, goTo } where goTo names the section it leads to
            // (i18n may also give a short answer a list: "type": "select" + "options")
            options: (f.options || (x.type && x.options)) && (f.options || x.options).map((o) => { const v = typeof o === "object" ? o.value : o; const t = opts[v] || (typeof o === "object" ? o : {});
              return { value: v, ar: t.ar || tidy(v), en: t.en || tidy(v), he: t.he || "", goTo: typeof o === "object" ? o.goTo : undefined, group: typeof o === "object" ? o.group : undefined, needs: typeof o === "object" ? o.needs : undefined }; }),
          };
        }),
      })),
    };
  } catch (e) {
    console.error("form", e);
    root.innerHTML = `<p class="lead">${bi(TEXT.notFound)}</p>`;
    return;
  }
  // The consent questions (the same titles in the meetup and join Google Forms and their Apps Scripts):
  // English and Hebrew by title, since their Google ids change from form to form. All of them are required.
  const CONSENT_TR = {
    "الخصوصية": { en: "Privacy", he: "פרטיות", opts: [
      [/ويستعملها/, "I have read the privacy page, and I agree that SANAD may store and use this information as described there.",
        "קראתי את דף הפרטיות, ואני מסכים/ה שסנד תשמור ותשתמש במידע הזה כמתואר בו."],
      [/ويضيفني/, "I have read the privacy policy and agree to it, and to SANAD contacting me by WhatsApp and email and adding me to the SANAD WhatsApp group.",
        "קראתי את מדיניות הפרטיות ואני מסכים/ה לה, וכן לכך שסנד תיצור איתי קשר בוואטסאפ ובמייל ותצרף אותי לקבוצת הוואטסאפ של סנד."],
      [/وأوافق عليها/, "I have read the privacy page and agree to it.", "קראתי את דף הפרטיות ואני מסכים/ה לו."]] },
    "الموافقة على التواصل": { en: "Agreement to be contacted", he: "הסכמה ליצירת קשר", opts: [
      [/عضويتي/, "I agree that SANAD may contact me by email and WhatsApp about my membership and community activities. I can ask them to stop at any time.",
        "אני מסכים/ה שסנד תיצור איתי קשר במייל ובוואטסאפ בנוגע לחברות שלי ולפעילויות הקהילה. אפשר לבקש להפסיק בכל עת."]] },
    "الصور": { en: "Photos", he: "צילומים", opts: [
      [/صور فعاليات/, "I agree to appear in published photos of SANAD events.", "אני מסכים/ה להופיע בתמונות שמתפרסמות מאירועי סנד."]] },
    "مجموعة واتساب سند": { en: "SANAD WhatsApp group", he: "קבוצת הוואטסאפ של סנד", opts: [[/إضافتي/,
      "I agree to be added to the SANAD WhatsApp group, and I know the group's members can see my number.",
      "אני מסכים/ה שיוסיפו אותי לקבוצת הוואטסאפ של סנד, וידוע לי שחברי הקבוצה יכולים לראות את המספר שלי."]] },
  };
  const PRIVACY_HINT = { ar: "نستخدم هذه المعلومات لإضافتكم إلى مجتمع سند، التواصل معكم، ولأغراض إحصائية. يطّلع عليها فريق سند فقط، ولا نشاركها مع أي جهة. يمكنكم طلب تعديل معلوماتكم أو حذفها في أي وقت عبر info@sanad-community.org.",
    en: "We use this information to add you to the SANAD community, to contact you, and for statistics. Only the SANAD team sees it, and we don't share it with anyone. You can ask us to correct or delete it at any time at info@sanad-community.org.",
    he: "אנחנו משתמשים במידע הזה כדי לצרף אתכם לקהילת סנד, ליצור איתכם קשר ולצורכי סטטיסטיקה. רק צוות סנד רואה אותו, ואנחנו לא משתפים אותו עם אף גורם. אפשר לבקש לתקן או למחוק את המידע בכל עת בכתובת info@sanad-community.org." };
  F.groups.forEach((g) => g.fields.forEach((f) => {
    if (f.hint && /بخصوص اللقاء/.test(f.hint.ar) && f.hint.en === f.hint.ar)
      f.hint = { ar: f.hint.ar, en: "To contact you about the meetup.", he: "כדי ליצור איתכם קשר בנוגע למפגש." };
    const title = String(f.ar).trim(), t = CONSENT_TR[title];
    if (!t) return;
    if (title === "الخصوصية") f.privacyLink = true; // a link to the privacy page under the question
    if (f.en === f.ar) f.en = t.en;
    if (!f.he) f.he = t.he;
    // the Google help texts carry the page's address; here the link below replaces it
    if (f.hint && /privacy(\.html)?/.test(f.hint.ar || "")) f.hint = title === "الخصوصية" && !["meetup", "suggestions", "nominate"].includes(key) ? PRIVACY_HINT : null; // (that text speaks of joining)
    (f.options || []).forEach((o) => { const x = t.opts.find(([re]) => re.test(o.value)); if (x && o.en === o.ar) { o.en = x[1]; o.he = o.he || x[2]; } });
  }));

  if (/^(join|volunteer|speakers)/.test(key || "")) F.google = null; // the join, volunteer and speaker nomination forms: only through the site (no Google Form line or link)
  let meetup = null;
  if (key === "meetup") {
    meetup = await prepareMeetup();
    if (!meetup) return;
    F.google = null; // registration only through the site: no Google Form link, no «تُرسل الإجابات مباشرة…» line
  }
  document.getElementById("formKicker").innerHTML = bi(F.kicker);
  // Safety net: a question type we can't render -> show the Google Form itself
  if (F.unsupported && F.unsupported.length) {
    document.getElementById("formTitle").innerHTML = bi(F.title);
    document.getElementById("formIntro").innerHTML = bi(F.intro);
    root.innerHTML = `<iframe class="jf-embed" src="${esc(F.embed)}" title="${esc(L(F.title))}"></iframe>`;
    return;
  }
  document.getElementById("formTitle").innerHTML = bi(F.title);
  document.getElementById("formIntro").innerHTML = bi(F.intro);
  const titleEl = document.querySelector("title");
  titleEl.dataset.ar = `${F.title.ar} | SANAD`; titleEl.dataset.en = `${F.title.en} | SANAD`; titleEl.dataset.he = F.title.he ? `${F.title.he} | SANAD` : "";
  titleEl.textContent = L(titleEl.dataset);

  // typed twice, by hand: the personal email and the phone (not the optional university email,
  // nor a field marked "once": true, like the contact form's; those are typed once and can be pasted)
  const twice = (f) => (f.type === "email" || f.type === "tel") && !f.once && !/الجامعي|university/i.test(String(f.ar || f.label || ""));
  // searchable lists: type "town", or type "search" with list "fields" / "specializations"
  const LISTS = {
    towns: { url: "data/towns.json", search: TEXT.townSearch, otherName: TEXT.townOtherName },
    fields: { url: "data/fields.json", search: TEXT.fieldSearch, otherName: TEXT.fieldOtherName, showAll: true },
    specializations: { url: "data/specializations.json", search: TEXT.specSearch, otherName: TEXT.specOtherName, showAll: true },
  };
  const SCRIPTS = {
    ar: /^[\u0600-\u06FF\u0750-\u077F\s'’\-.]+$/,
    en: /^[A-Za-z\u00C0-\u024F\s'’\-.]+$/,
    he: /^[\u0590-\u05FF\s'’"\-.]+$/,
  };
  const listOf = (f) => (f.type === "town" ? "towns" : f.type === "search" ? f.list : "");
  function fieldHtml(f) {
    const name = `entry.${f.id}`;
    // filled automatically (e.g. which meetup); kept out of sight but still sent
    if (f.fixed != null) return `<div class="jf-field jf-fixed" data-id="${f.id}"><input type="hidden" name="${name}" value="${esc(f.fixed)}"><p class="jf-error"></p></div>`;
    // (a title that already says «اختياري» or «إن وُجدت» gets no «(اختياري)»)
    const star = f.required ? ' <span class="jf-req" aria-hidden="true">*</span>' : f.oneOf || /اختياري|إن وُ?جدت/.test(f.ar || "") ? "" : ` <span class="jf-opt">(${bi(TEXT.optional)})</span>`;
    // a question's hint may start with a link (e.g. «شاهدوا أمثلة…» on the directory question)
    const link = f.hintLink ? `<a class="jf-hint-link" href="${esc(f.hintLink.href)}" target="_blank" rel="noopener">${bi(f.hintLink)}</a>` : "";
    const hint = f.hint || link ? `<span class="jf-hint">${link}${link && f.hint ? " " : ""}${f.hint ? bi(f.hint) : ""}</span>` : "";
    const req = f.required ? " required" : "";
    // not a question: the directory profile these answers make, as the directory will show it (members.js lends the card)
    // (or, with "example", a made-up complete profile)
    if (f.type === "profilePreview" || f.type === "profileExample") return `<div class="jf-field jf-wide jf-profile-preview${f.example ? " jf-profile-example" : ""}" data-id="${f.id}"${f.showIf ? " hidden" : ""}>
        <p class="jf-label">${bi(f)}</p>${hint}<div class="md-detail ma-preview-card" inert></div><p class="jf-error"></p></div>`;
    // a field typed twice (email, phone) takes a whole row: the box and its confirmation side by side
    const cls = `jf-field${f.wide || f.type === "textarea" || f.type === "radio" ? " jf-wide" : ""}${twice(f) && !["select", "textarea"].includes(f.type) ? " jf-twice" : ""}`;
    if (f.type === "checkbox") {
      return `<fieldset class="${cls} jf-wide" data-id="${f.id}"${f.showIf ? " hidden" : ""}><legend class="jf-label">${bi(f)}${star}</legend>${hint}
        <div class="jf-choices${f.privacyLink || f.tick ? " jf-ticks" : ""}">${f.options.map((o) => `<label class="jf-choice${f.privacyLink || f.tick ? " jf-tick" : ""}"${o.needs ? ` data-needs="${esc(o.needs)}" hidden` : ""}><input type="checkbox" name="${name}" value="${esc(o.value)}"><span ${da(o)}>${esc(L(o))}</span></label>`).join("")}${otherChoice(f, "checkbox", name)}</div>
        ${f.privacyLink ? `<a class="jf-hint" href="privacy" target="_blank" rel="noopener" ${da(TEXT.privacyRead)}>${esc(L(TEXT.privacyRead))}</a>` : ""}
        <p class="jf-error" aria-live="polite"></p></fieldset>`;
    }
    if (f.type === "radio") {
      return `<fieldset class="${cls}" data-id="${f.id}"${f.showIf ? " hidden" : ""}><legend class="jf-label">${bi(f)}${star}</legend>${hint}
        <div class="jf-choices">${f.options.map((o, i) => `<label class="jf-choice"><input type="radio" name="${name}" value="${esc(o.value)}"${i === 0 ? req : ""}><span ${da(o)}>${esc(L(o))}</span></label>`).join("")}${otherChoice(f, "radio", name)}</div>
        <p class="jf-error" aria-live="polite"></p></fieldset>`;
    }
    let input;
    if (f.type === "select") {
      // options with a "group" sit under its heading (<optgroup>)
      const opt = (o) => `<option value="${esc(o.value)}" ${da(o)}>${esc(L(o))}</option>`;
      const groups = [];
      f.options.forEach((o) => { const last = groups[groups.length - 1]; if (last && (last.g && o.group ? last.g.ar === o.group.ar : last.g === o.group)) last.o.push(o); else groups.push({ g: o.group, o: [o] }); });
      input = `<select id="f${f.id}" name="${name}"${req}><option value="" ${da(TEXT.choose)}>${esc(L(TEXT.choose))}</option>${groups.map(({ g, o }) => (g
        ? `<optgroup label="${esc(L(g))}" data-lbl-ar="${esc(g.ar)}" data-lbl-en="${esc(g.en)}" data-lbl-he="${esc(g.he)}">${o.map(opt).join("")}</optgroup>` : o.map(opt).join(""))).join("")}${f.other ? `<option value="${OTHER_VALUE}" ${da(OTHER_PICK)}>${esc(L(OTHER_PICK))}</option>` : ""}</select>${f.other ? `<input type="text" class="jf-other-text jf-other-box" data-for="${f.id}" maxlength="200" hidden ${ph(OTHER_WRITE)} aria-label="${esc(L(OTHER_PICK))}">` : ""}`;
    } else if (f.type === "textarea") {
      input = `<textarea id="f${f.id}" name="${name}" rows="3"${f.maxLength ? ` maxlength="${+f.maxLength}"` : ""}${f.english ? ' dir="ltr"' : ""}${req}></textarea>`;
    } else if (f.type === "keywords") {
      // free keywords as chips (Enter or a comma adds one); sent as one line, "a, b, c"
      input = `<div class="jf-kw-wrap"><div class="jf-kw" data-max="${f.max || 5}"><span class="jf-kw-chips"></span><input id="f${f.id}" class="jf-kw-input" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="f${f.id}list" autocomplete="off" dir="auto" ${ph(TEXT.kwAdd)}></div>
          <ul class="jf-pick-list" id="f${f.id}list" role="listbox" hidden></ul></div>
        <input type="hidden" name="${name}">`;
    } else if (LISTS[listOf(f)]) {
      // a search box over a list (towns, fields, specializations), with «آخر» for what isn't there;
      // the chosen item (or the typed «آخر» text) goes in the hidden input that is sent
      const li = LISTS[listOf(f)];
      input = `<div class="jf-pick" data-list="${listOf(f)}"${f.near ? ` data-near="${esc(f.near)}"` : ""}><input id="f${f.id}" class="jf-pick-input" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="f${f.id}list" autocomplete="off" ${ph(f.placeholder || li.search)}>
          <ul class="jf-pick-list" id="f${f.id}list" role="listbox" hidden></ul></div>
        <input class="jf-pick-other" type="text" aria-label="${esc(L(li.otherName))}" ${ph(li.otherName)} hidden>
        <input type="hidden" name="${name}">`;
    } else {
      const type = f.type === "year" ? "text" : f.type;
      const extra = f.type === "year" ? ' inputmode="numeric" maxlength="4"' : f.type === "date" ? ` min="1940-01-01" max="${new Date().getFullYear() - 10}-12-31"` : f.type === "tel" ? ' inputmode="tel" dir="ltr"' : f.type === "email" || f.type === "url" ? ' dir="ltr"' : "";
      // an example in the box (a question's "placeholder", e.g. «مثلًا: سخنين» or "linkedin.com/in/…")
      input = `<input id="f${f.id}" name="${name}" type="${type}"${f.auto ? ` autocomplete="${f.auto}"` : ""}${extra}${f.english ? ' dir="ltr"' : ""}${f.placeholder ? " " + ph(f.placeholder) : ""}${req}${twice(f) ? " data-nocopy" : ""}>`;
      // email and phone are typed twice (no copy and paste), so a typo can't slip through
      if (twice(f)) {
        const t = f.type === "email" ? TEXT.confirmEmail : TEXT.confirmPhone;
        input += `<label class="jf-sublabel" for="f${f.id}c" ${da(t)}>${esc(L(t))}</label>
          <input id="f${f.id}c" class="jf-confirm" type="${type}" autocomplete="off"${extra}><span class="jf-match" hidden ${da(TEXT.match)}>${esc(L(TEXT.match))}</span>`;
      }
    }
    return `<div class="${cls}" data-id="${f.id}"${f.showIf ? " hidden" : ""}><label class="jf-label" for="f${f.id}">${bi(f)}${star}</label>${input}${hint}<p class="jf-error" aria-live="polite"></p></div>`;
  }

  root.innerHTML = `
    ${meetup ? meetup.infoHtml : ""}
    ${F.preview ? `<p class="jf-preview">${bi(meetup ? TEXT.meetupPreview : TEXT.preview)}</p>` : ""}
    <form class="jf" novalidate>
      ${F.groups.map((g, i) => `
        <section class="jf-group" data-group="${i}">
          <h2><span class="jf-step">${i + 1}</span>${bi(g)}</h2>
          ${g.text && (g.text.ar || g.text.en) ? `<div class="jf-group-text" ${da(g.text)}>${esc(L(g.text))}</div>` : ""}
          <div class="jf-grid">${g.fields.map(fieldHtml).join("")}</div>
        </section>`).join("")}
      <div class="jf-footer">
        <button type="submit" class="btn btn-primary jf-submit">${bi(TEXT.submit)}</button>
        <p class="jf-send-error" aria-live="polite"></p>
        ${(() => { // the privacy page link, unless a question already links to it
          const linked = key === "volunteer" || key === "speakers" || F.groups.some((g) => g.fields.some((f) => f.privacyLink)); // (the volunteer form: no line at all)
          const parts = [F.google ? bi(TEXT.privacy) : "", linked ? "" : `<a href="privacy" target="_blank" rel="noopener">${bi(TEXT.privacyPage)}</a>`,
            F.google ? `<a href="${F.google}" target="_blank" rel="noopener">${bi(TEXT.google)}</a>` : ""];
          return parts.some(Boolean) ? `<p class="jf-privacy">${parts[0]} ${[parts[1], parts[2]].filter(Boolean).join(" · ")}</p>` : "";
        })()}
      </div>
    </form>
    <div class="jf-done" hidden>
      <div class="jf-done-icon" aria-hidden="true">✓</div>
      <h2>${bi((!F.preview && F.doneTitle) || TEXT.doneTitle)}</h2>
      <p>${bi(F.preview ? TEXT.previewDone : F.done)}</p>
      <div class="jf-done-next" hidden></div>
      ${meetup && meetup.payUrl ? `<p class="jf-pay-note" hidden>${bi(TEXT.payNote)}</p>` : ""}
      ${meetup ? `<div class="jf-join-note" hidden><p>${bi(TEXT.notMember)}</p><a class="btn btn-ghost btn-small" href="join">${bi(TEXT.joinBtn)}</a></div>` : ""}
      <div class="actions jf-done-actions">
        ${meetup && meetup.payUrl ? `<a class="btn btn-primary jf-pay-btn" href="${esc(meetup.payUrl)}" target="_blank" rel="noopener" hidden>${bi(TEXT.payNow)}</a>` : ""}
        <a class="btn ${meetup ? "btn-ghost" : "btn-primary"} jf-done-home" href="./">${bi(TEXT.doneHome)}</a>
      </div>
    </div>`;

  const form = root.querySelector("form");
  const all = F.groups.flatMap((g) => g.fields);

  // conditional fields (e.g. "other institution")
  const syncConditional = () => all.filter((f) => f.showIf).forEach((f) => {
    const src = form.elements[`entry.${f.showIf.id}`];
    const show = !!src && [].concat(f.showIf.value).includes(src.value);
    const box = form.querySelector(`.jf-field[data-id="${f.id}"]`);
    box.hidden = !show;
  });
  form.addEventListener("change", syncConditional);

  // a question whose wording depends on an earlier answer: "labelIf": [{ id, value, ar, en, he }], the first that
  // matches wins, else the question's own label (e.g. «الحالية» for a student, «الأخيرة» for a graduate)
  const syncLabels = () => all.filter((f) => f.labelIf).forEach((f) => {
    const span = form.querySelector(`[data-id="${f.id}"] .jf-label > span[data-ar]`);
    if (!span) return;
    const t = f.labelIf.find((c) => { const src = form.elements[`entry.${c.id}`]; return src && [].concat(c.value).includes(src.value); }) || f;
    Object.assign(span.dataset, { ar: t.ar || "", en: t.en || "", he: t.he || "" });
    span.textContent = L(t);
  });
  form.addEventListener("change", syncLabels);

  // speaking to the person by their gender (from «الجنس»): a question's "gendered": { m: {...}, f: {...} } holds the
  // label / hint / hintLink / options ({ value: text }) for a man and for a woman; otherwise the plural, as written
  const GENDER = { "ذكر": "m", "أنثى": "f" };
  const setText = (el, t) => { if (!el) return; Object.assign(el.dataset, { ar: t.ar || "", en: t.en || "", he: t.he || "" }); el.textContent = L(t); };
  const syncGender = () => {
    const g = GENDER[(form.elements["entry.gender"] || {}).value] || "";
    all.filter((f) => f.gendered).forEach((f) => {
      const box = form.querySelector(`[data-id="${f.id}"]`), v = (g && f.gendered[g]) || {};
      if (!box) return;
      setText(box.querySelector(".jf-label > span[data-ar]"), { ...f, ...v.label });
      if (f.hint) setText(box.querySelector(".jf-hint > span[data-ar]"), { ...f.hint, ...v.hint });
      if (f.hintLink) setText(box.querySelector(".jf-hint-link > span[data-ar]"), { ...f.hintLink, ...v.hintLink });
      (f.options || []).forEach((o) => {
        const el = [...box.querySelectorAll("input[value], option[value]")].find((x) => x.value === o.value);
        setText(el && (el.tagName === "OPTION" ? el : el.nextElementSibling), { ...o, ...(v.options || {})[o.value] });
      });
    });
  };
  form.addEventListener("change", syncGender);

  // Sections by answer (like Google Forms' "go to section based on answer"): starting from the first
  // section, follow the chosen options' goTo (or the section's own "next", or simply the next one).
  // Sections off the path are hidden, not required and not sent. Until a branching question is
  // answered, the sections after it stay hidden.
  const sections = [...form.querySelectorAll(".jf-group")];
  const branching = F.groups.some((g) => g.gid || g.fields.some((f) => (f.options || []).some((o) => o.goTo)));
  let visited = F.groups.map((g, i) => i);
  const indexOf = (target) => (typeof target === "number" ? target : F.groups.findIndex((g) => g.gid === target));
  const syncSections = () => {
    if (!branching) return;
    visited = [];
    let i = 0;
    while (i >= 0 && i < F.groups.length && !visited.includes(i)) {
      visited.push(i);
      const g = F.groups[i];
      let target, waiting = false;
      g.fields.forEach((f) => {
        if (!(f.options || []).some((o) => o.goTo)) return;
        const chosen = f.options.find((o) => o.value === values(f)[0]);
        if (!chosen) waiting = true;
        else if (chosen.goTo) target = chosen.goTo;
      });
      if (waiting) break;
      const next = target || g.next;
      if (next === "end") break;
      i = next ? indexOf(next) : i + 1;
    }
    sections.forEach((sec, k) => { sec.hidden = !visited.includes(k); });
    visited.forEach((k, n) => { sections[k].querySelector(".jf-step").textContent = n + 1; });
  };
  form.addEventListener("change", syncSections);
  const isShown = (f) => { const box = form.querySelector(`.jf-field[data-id="${f.id}"]`); return !box.hidden && !box.closest(".jf-group").hidden; };

  // a progress bar: how many of the required questions you can see now are answered (the path changes with your answers)
  const bar = document.createElement("div");
  bar.className = "jf-progress";
  bar.innerHTML = `<span class="jf-progress-text"></span><span class="jf-progress-track"><span class="jf-progress-fill"></span></span>`;
  form.prepend(bar);
  const syncProgress = () => {
    const req = all.filter((f) => f.required && f.type !== "section" && form.querySelector(`.jf-field[data-id="${f.id}"]`) && isShown(f));
    const done = req.filter((f) => values(f).length).length;
    const pct = req.length ? Math.round((done / req.length) * 100) : 0;
    bar.querySelector(".jf-progress-fill").style.width = `${pct}%`;
    bar.querySelector(".jf-progress-text").textContent = `${L(TEXT.progress)} ${pct}%`;
  };
  form.addEventListener("input", syncProgress);
  form.addEventListener("change", () => setTimeout(syncProgress, 0));
  setTimeout(syncProgress, 0);

  // the live profile preview: the answers by question title, as the database keeps them, through the same mapping
  // «ملفي» uses to fill a new profile (members.js fromJoinAnswers), drawn with the directory's own card
  all.filter((f) => f.example && window.SanadProfile).forEach((f) => {
    form.querySelector(`.jf-field[data-id="${f.id}"] .ma-preview-card`).innerHTML = window.SanadProfile.body(f.example);
  });
  const previewBox = form.querySelector(".jf-profile-preview:not(.jf-profile-example) .ma-preview-card");
  if (previewBox) {
    let queued = false;
    const draw = async () => {
      queued = false;
      if (!window.SanadProfile || previewBox.closest("[hidden]")) return;
      const answers = Object.fromEntries(all.filter((f) => f.label && isShown(f)).map((f) => [f.label, values(f).join(", ")]));
      try {
        const p = await window.SanadProfile.fromAnswers(answers);
        previewBox.innerHTML = window.SanadProfile.body({ ...p, name_ar: p.name_ar || "…", visibility: "public" });
      } catch (err) {}
    };
    const queue = () => { if (!queued) { queued = true; setTimeout(draw, 120); } };
    form.addEventListener("input", queue);
    form.addEventListener("change", queue);
    form.addEventListener("focusout", queue); // (keywords and list picks settle on leaving the box)
  }

  // a choice with "needs" shows only once that question is answered (e.g. «رابط لينكدإن» once there is a LinkedIn link)
  const syncNeeds = () => form.querySelectorAll(".jf-choice[data-needs]").forEach((lab) => {
    const src = all.find((f) => f.id === lab.dataset.needs);
    const has = !!src && values(src).length > 0;
    lab.hidden = !has;
    if (!has) lab.querySelector("input").checked = false;
  });
  form.addEventListener("input", syncNeeds);
  form.addEventListener("change", syncNeeds);
  setTimeout(syncNeeds, 0);

  // all chosen/typed values of a question (checkboxes can have several)
  const values = (f) => {
    const keep = (v) => v !== OTHER_VALUE || !!otherText(f); // «أخرى» counts only once something is written next to it
    if (f.type === "checkbox") return [...form.querySelectorAll(`input[name="entry.${f.id}"]:checked`)].map((i) => i.value).filter(keep);
    const el = form.elements[`entry.${f.id}`];
    const v = ((el && el.value) || "").trim();
    return v && keep(v) ? [v] : [];
  };
  const otherText = (f) => { const t = f.other && form.querySelector(`.jf-other-text[data-for="${f.id}"]`); return t ? t.value.trim() : ""; };
  // typing next to «أخرى» ticks it
  // (in a list: choosing «أخرى…» shows its box)
  form.querySelectorAll("select").forEach((sel) => {
    const t = form.querySelector(`.jf-other-box[data-for="${sel.id.slice(1)}"]`);
    if (t) sel.addEventListener("change", () => { t.hidden = sel.value !== OTHER_VALUE; if (!t.hidden) t.focus(); });
  });
  form.querySelectorAll(".jf-choice .jf-other-text").forEach((t) => t.addEventListener("input", () => {
    const box = t.closest(".jf-choice").querySelector("input[type=radio], input[type=checkbox]");
    if (t.value.trim() && !box.checked) { box.checked = true; box.dispatchEvent(new Event("change", { bubbles: true })); }
  }));

  syncSections();

  // Searchable lists (towns, fields, specializations)
  const picks = [...form.querySelectorAll(".jf-pick")];
  if (picks.length) {
    // so «اطيبه» finds «الطيبة» and «tayibe» finds "Tayibe": no diacritics, one alef, ة = ه, ى = ي, Hebrew geresh dropped
    const norm = (t) => String(t || "").toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي")
      .replace(/[\u05B0-\u05C7'"׳״`’\-]/g, "").replace(/\s+/g, " ").trim();
    const data = {};
    const load = (k) => data[k] || (data[k] = fetch(LISTS[k].url).then((r) => r.json()).then((t) => t.map((x) => ({ ...x, _s: norm([x.ar, x.he, x.en, x.alias].join(" ")) /* alias: another name it is found by, e.g. "Biology" */ }))).catch(() => []));
    [...new Set(picks.map((w) => w.dataset.list))].concat("fields").forEach(load);
    let fieldsList = [];
    load("fields").then((t) => { fieldsList = t; });
    const shown = (x) => { const l = lang(); return (l === "ar" ? x.ar : l === "en" ? x.en : x.he) || x.ar || x.he || x.en; };
    // the grey text next to an item: a field's or specialization's English name (Arabic when the page is in English),
    // a town's Hebrew name
    const alt = (x, k) => {
      const l = lang();
      if (k !== "towns") return l === "en" ? x.ar : x.en;
      return [l !== "he" && x.he, l === "he" && (x.ar || x.en)].filter(Boolean)[0] || "";
    };
    picks.forEach(async (wrap) => {
      const k = wrap.dataset.list, all = await load(k);
      const box = wrap.closest(".jf-field"), inp = wrap.querySelector("input"), list = wrap.querySelector("ul");
      const otherInp = box.querySelector(".jf-pick-other"), out = box.querySelector('input[type="hidden"]');
      let items = [], active = -1;
      // specializations of the chosen field come first
      const nearKey = () => {
        const id = wrap.dataset.near, el = id && form.elements[`entry.${id}`];
        const f = el && fieldsList.find((y) => y.ar === el.value);
        return f ? f.key : "";
      };
      const set = (v) => { out.value = v; out.dispatchEvent(new Event("change", { bubbles: true })); };
      const opts = () => [...list.querySelectorAll('[role="option"]')];
      const close = () => { list.hidden = true; inp.setAttribute("aria-expanded", "false"); inp.removeAttribute("aria-activedescendant"); active = -1; };
      const mark = (i) => {
        active = i;
        opts().forEach((li, n) => li.setAttribute("aria-selected", n === i ? "true" : "false"));
        const li = opts()[i];
        if (li) { inp.setAttribute("aria-activedescendant", li.id); li.scrollIntoView({ block: "nearest" }); }
      };
      const draw = (focusOnly) => {
        const q = norm(inp.value), near = nearKey();
        if (!q && !(LISTS[k].showAll || near)) { close(); return; }
        // nothing typed yet: the whole list (a list with showAll), the chosen field's specializations first
        if (!q) items = LISTS[k].showAll ? [...all.filter((x) => near && x.area === near), ...all.filter((x) => !near || x.area !== near)] : all.filter((x) => x.area === near);
        else {
          const words = q.split(" ");
          const rank = (x) => (norm(shown(x)).startsWith(q) ? 0 : x._s.split(" ").some((w) => w.startsWith(words[0])) ? 1 : 2) - (near && x.area === near ? 3 : 0);
          items = all.filter((x) => words.every((w) => x._s.includes(w))).sort((a, b) => rank(a) - rank(b) || shown(a).length - shown(b).length).slice(0, 10);
        }
        if (focusOnly && !items.length) { close(); return; }
        list.innerHTML = (items.length ? "" : `<li class="jf-pick-none" role="presentation">${esc(L(TEXT.listNone))}</li>`) +
          items.map((x, n) => `<li role="option" id="${inp.id}o${n}" data-k="${n}">${esc(shown(x))}${alt(x, k) ? ` <bdi class="jf-pick-alt" dir="auto">${esc(alt(x, k))}</bdi>` : ""}</li>`).join("") +
          `<li role="option" id="${inp.id}oo" data-k="other" class="jf-pick-otheropt">${esc(L(TEXT.listOther))}</li>`;
        list.hidden = false; inp.setAttribute("aria-expanded", "true"); mark(q && items.length ? 0 : -1);
      };
      const choose = (n) => {
        if (n === "other") {
          inp.value = L(TEXT.listOther).replace(/\s*\(.*\)$/, ""); otherInp.hidden = false; set(otherInp.value.trim()); close(); otherInp.focus();
        } else {
          const x = items[n]; if (!x) return;
          inp.value = shown(x); otherInp.hidden = true; set(x.ar || x.he); close();
        }
      };
      inp.addEventListener("input", () => { set(""); otherInp.hidden = true; draw(); });
      inp.addEventListener("focus", () => { if (!out.value) draw(true); });
      inp.addEventListener("click", () => { if (list.hidden && !out.value) draw(true); });
      inp.addEventListener("keydown", (e) => {
        const o = opts();
        if (e.key === "ArrowDown") { e.preventDefault(); if (list.hidden) draw(); else mark(Math.min(o.length - 1, active + 1)); }
        else if (e.key === "ArrowUp") { e.preventDefault(); mark(Math.max(0, active - 1)); }
        else if (e.key === "Enter" && !list.hidden && o[active]) { e.preventDefault(); choose(o[active].dataset.k === "other" ? "other" : +o[active].dataset.k); }
        else if (e.key === "Escape") close();
      });
      list.addEventListener("mousedown", (e) => { const li = e.target.closest('[role="option"]'); if (!li) return; e.preventDefault(); choose(li.dataset.k === "other" ? "other" : +li.dataset.k); });
      inp.addEventListener("blur", () => setTimeout(close, 150));
      otherInp.addEventListener("input", () => set(otherInp.value.trim()));
    });
  }

  // Keyword chips (research interests), suggesting the words other members already use (so people pick the same ones,
  // like on Google Scholar): the database's list (public.interest_keywords, words only) plus a starting list
  const kwBoxes = [...form.querySelectorAll(".jf-kw")];
  if (kwBoxes.length) {
    const SB_URL = "https://mcsykbnppqvstavcrrzd.supabase.co", SB_KEY = "sb_publishable__mkK7bbpu4SJ5B1R8_tRig_SVBFyhir"; // public by design
    let known = [];
    Promise.all([
      fetch(`${SB_URL}/rest/v1/rpc/interest_keywords`, { method: "POST", headers: { apikey: SB_KEY, "Content-Type": "application/json" }, body: "{}" })
        .then((r) => (r.ok ? r.json() : [])).then((rows) => rows.map((r) => r.keyword)).catch(() => []),
      fetch("data/interests-seed.json").then((r) => r.json()).catch(() => []),
    ]).then(([used, seed]) => {
      const seen = new Set();
      known = [...used, ...seed].filter((w) => w && !seen.has(w.toLowerCase()) && seen.add(w.toLowerCase()));
    });
    kwBoxes.forEach((wrap) => {
      const box = wrap.closest(".jf-field"), inp = wrap.querySelector("input"), chips = wrap.querySelector(".jf-kw-chips");
      const list = box.querySelector(".jf-pick-list"), out = box.querySelector('input[type="hidden"]');
      const max = +wrap.dataset.max, f = all.find((x) => x.id === box.dataset.id);
      let words = [], items = [], active = -1;
      const draw = () => {
        chips.innerHTML = words.map((w, n) => `<span class="jf-kw-chip" dir="auto">${esc(w)}<button type="button" data-n="${n}" aria-label="${esc(L(TEXT.kwRemove))} ${esc(w)}">×</button></span>`).join("");
        out.value = words.join(", ");
        inp.placeholder = words.length >= max ? L(TEXT.kwMax) : L(TEXT.kwAdd);
        inp.disabled = words.length >= max;
        out.dispatchEvent(new Event("change", { bubbles: true }));
      };
      const close = () => { list.hidden = true; inp.setAttribute("aria-expanded", "false"); inp.removeAttribute("aria-activedescendant"); active = -1; };
      const mark = (i) => {
        active = i;
        [...list.children].forEach((li, n) => li.setAttribute("aria-selected", n === i ? "true" : "false"));
        if (list.children[i]) { inp.setAttribute("aria-activedescendant", list.children[i].id); list.children[i].scrollIntoView({ block: "nearest" }); }
      };
      const suggest = () => {
        const q = inp.value.trim().toLowerCase();
        if (!q) { close(); return; }
        const taken = new Set(words.map((w) => w.toLowerCase()));
        const hits = known.filter((w) => !taken.has(w.toLowerCase()) && w.toLowerCase().includes(q))
          .sort((a, b) => (b.toLowerCase().startsWith(q) - a.toLowerCase().startsWith(q))).slice(0, 8);
        const exact = hits.some((w) => w.toLowerCase() === q);
        items = exact ? hits : [...hits, null]; // null = «add what I typed»
        list.innerHTML = items.map((w, n) => `<li role="option" id="${inp.id}o${n}" dir="auto"${w ? "" : ' class="jf-pick-otheropt"'}>${esc(w || L(TEXT.kwNew).replace("%s", inp.value.trim()))}</li>`).join("");
        list.hidden = false; inp.setAttribute("aria-expanded", "true"); mark(0);
      };
      const add = (w) => {
        w = (w || inp.value).replace(/,/g, " ").replace(/\s+/g, " ").trim().slice(0, 55); // (5 × 55 fits the directory's 300 characters)
        if (!w) return;
        if (f && f.english && /[\u0590-\u05FF\u0600-\u06FF]/.test(w)) {
          box.classList.add("has-error"); box.querySelector(".jf-error").textContent = L(TEXT.errEnglish); return;
        }
        w = known.find((k) => k.toLowerCase() === w.toLowerCase()) || w; // the same spelling as everyone else
        if (words.length < max && !words.some((x) => x.toLowerCase() === w.toLowerCase())) words.push(w);
        inp.value = ""; box.classList.remove("has-error"); box.querySelector(".jf-error").textContent = "";
        close(); draw();
      };
      inp.addEventListener("keydown", (e) => {
        if (e.isComposing) return;
        if (e.key === "ArrowDown" && !list.hidden) { e.preventDefault(); mark(Math.min(items.length - 1, active + 1)); }
        else if (e.key === "ArrowUp" && !list.hidden) { e.preventDefault(); mark(Math.max(0, active - 1)); }
        else if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(!list.hidden && active >= 0 ? items[active] : null); }
        else if (e.key === "Escape") close();
        else if (e.key === "Backspace" && !inp.value && words.length) { words.pop(); draw(); }
      });
      inp.addEventListener("input", () => { if (inp.value.includes(",")) add(); else suggest(); }); // (phone keyboards: the comma)
      inp.addEventListener("blur", () => setTimeout(() => { if (inp.value.trim()) add(); else close(); }, 150));
      list.addEventListener("mousedown", (e) => { const li = e.target.closest('[role="option"]'); if (!li) return; e.preventDefault(); add(items[[...list.children].indexOf(li)]); inp.focus(); });
      chips.addEventListener("click", (e) => { const b = e.target.closest("button[data-n]"); if (!b) return; words.splice(+b.dataset.n, 1); draw(); inp.focus(); });
      wrap.addEventListener("click", (e) => { if (e.target === wrap) inp.focus(); });
    });
  }

  function check(f) {
    const box = form.querySelector(`.jf-field[data-id="${f.id}"]`);
    if (!isShown(f)) return true;
    const value = values(f).join(",");
    let err = "";
    if (LISTS[listOf(f)] && !value && box.querySelector(".jf-pick-input").value.trim()) err = L(TEXT.errList);
    else if (f.required && !value) err = L(TEXT.errRequired);
    // "at least one of": fields sharing f.oneOf (e.g. the links) — one of them is enough
    else if (f.oneOf && !value && !all.some((x) => x.oneOf === f.oneOf && isShown(x) && values(x).join(""))) err = L(TEXT.errOneOf);
    // an answer that needs other questions filled in (e.g. «show my links» needs at least one link)
    else if (f.needs && value === f.needs.value && !all.some((x) => f.needs.ids.includes(x.id) && values(x).join(""))) err = L(f.needs.error);
    // answers asked in English (the directory profile's bio and interests): no Arabic or Hebrew letters
    else if (value && f.english && /[\u0590-\u05FF\u0600-\u06FF]/.test(value)) err = L(TEXT.errEnglish);
    // names in one script: Arabic, English or Hebrew letters (spaces, hyphens, apostrophes and dots allowed)
    else if (value && f.script && !SCRIPTS[f.script].test(value.trim())) err = L({ ar: TEXT.errArabic, en: TEXT.errEnglish, he: TEXT.errHebrew }[f.script]);
    else if (value && f.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) err = L(TEXT.errEmail);
    else if (value && f.type === "year" && !/^(19|20)\d{2}$/.test(value)) err = L(TEXT.errYear);
    else if (value && f.type === "date" && !(/^\d{4}-\d{2}-\d{2}$/.test(value) && value >= "1940-01-01" && value <= `${new Date().getFullYear() - 10}-12-31`)) err = L(TEXT.errDate);
    else if (value && f.type === "tel" && (!/^[\d\s()+\-.]+$/.test(value) || value.replace(/\D/g, "").length < 9 || value.replace(/\D/g, "").length > 15)) err = L(TEXT.errPhone);
    const confirm = box.querySelector(".jf-confirm");
    if (!err && confirm && value && norm(f, confirm.value) !== norm(f, value)) err = L(f.type === "email" ? TEXT.errMismatchEmail : TEXT.errMismatchPhone);
    box.classList.toggle("has-error", !!err);
    box.querySelector(".jf-error").textContent = err;
    return !err;
  }
  // the same email / number, ignoring case and spaces (and anything but digits in a phone number)
  const norm = (f, v) => (f.type === "tel" ? String(v).replace(/\D/g, "") : String(v).trim().toLowerCase());
  const markMatch = (box) => {
    const f = all.find((x) => x.id === box.dataset.id), c = box.querySelector(".jf-confirm"), v = values(f).join("");
    box.querySelector(".jf-match").hidden = !(v && c.value && norm(f, c.value) === norm(f, v));
  };
  form.addEventListener("input", (e) => { const box = e.target.closest(".jf-field"); if (box && box.querySelector(".jf-confirm")) markMatch(box); });
  // email and phone: no pasting into either box, and no copying out of the first one
  ["paste", "drop"].forEach((ev) => form.addEventListener(ev, (e) => {
    if (!e.target.classList || !(e.target.classList.contains("jf-confirm") || e.target.hasAttribute("data-nocopy"))) return;
    e.preventDefault();
    const box = e.target.closest(".jf-field");
    box.querySelector(".jf-error").textContent = L(TEXT.noPaste);
  }));
  ["copy", "cut"].forEach((ev) => form.addEventListener(ev, (e) => { if (e.target.hasAttribute && e.target.hasAttribute("data-nocopy")) e.preventDefault(); }));
  form.addEventListener("input", (e) => {
    const box = e.target.closest(".jf-field"), f = box && all.find((x) => x.id === box.dataset.id);
    if (f && f.oneOf) all.filter((x) => x.oneOf === f.oneOf).forEach((x) => { const b = form.querySelector(`.jf-field[data-id="${x.id}"]`); if (b && b.classList.contains("has-error")) check(x); });
    if (f) all.filter((x) => x.needs && x.needs.ids.includes(f.id)).forEach((x) => { const b = form.querySelector(`.jf-field[data-id="${x.id}"]`); if (b && b.classList.contains("has-error")) check(x); });
  });
  form.addEventListener("focusout", (e) => {
    const box = e.target.closest(".jf-field");
    if (box && box.classList.contains("has-error")) check(all.find((f) => f.id === box.dataset.id));
  });
  form.addEventListener("change", (e) => {
    const box = e.target.closest(".jf-field");
    if (box && box.classList.contains("has-error")) check(all.find((f) => f.id === box.dataset.id));
  });

  // After sending. The website can't look up who is a member (that list is private), so the meetup page
  // shows the join note to everyone except a browser that sent the join form here; the confirmation
  // email says it only to people who really aren't members (Code.gs).
  const showDone = () => {
    form.hidden = true;
    const done = root.querySelector(".jf-done");
    // the thank-you text by gender, like the questions (the form's "doneGendered": { m, f }; else "done", in the plural)
    const sex = F.doneGendered && !F.preview && GENDER[(form.elements["entry.gender"] || {}).value];
    if (sex && F.doneGendered[sex]) {
      const { title, ...text } = F.doneGendered[sex];
      setText(done.querySelector(":scope > p > span[data-ar]"), { ...F.done, ...text });
      if (title && F.doneTitle) setText(done.querySelector(":scope > h2 > span[data-ar]"), { ...F.doneTitle, ...title });
    }
    let joined = false;
    try { joined = !!localStorage.getItem("sanad-joined"); } catch (err) {}
    const note = done.querySelector(".jf-join-note");
    if (note) note.hidden = joined || signedMember; // a signed-in member is one
    // the payment, only for someone who has something to pay (a meal, or an entry fee)
    if (meetup && meetup.payUrl) {
      const mealField = all.find((f) => /الطعام|طعام|food/i.test(f.ar || "") && f.type === "radio");
      const pays = meetup.due(mealField ? values(mealField)[0] : "") > 0;
      done.querySelectorAll(".jf-pay-note, .jf-pay-btn").forEach((x) => { x.hidden = !pays; });
      const home = done.querySelector(".jf-done-home"); // the main button: pay, or else back home
      if (home) home.classList.replace(pays ? "btn-primary" : "btn-ghost", pays ? "btn-ghost" : "btn-primary");
    }
    if (/^join/.test(key || "") && !F.preview) { try { localStorage.setItem("sanad-joined", "1"); } catch (err) {} }
    // what to do next, by an answer (the form's "doneActions", e.g. «أكملوا ملفكم الآن» → «ملفي»)
    const next = (F.doneActions || []).find((a) => !a.showIf || [].concat(a.showIf.value).includes(values(all.find((f) => f.id === a.showIf.id) || {}).join("")));
    if (next) {
      const box = done.querySelector(".jf-done-next");
      box.innerHTML = `${next.text ? `<p>${bi(next.text)}</p>` : ""}<a class="btn ${next.primary ? "btn-primary" : "btn-ghost"}" href="${esc(next.href)}">${bi(next.label)}</a>`;
      box.hidden = false;
      if (next.primary) done.querySelector(".jf-done-home").classList.replace("btn-primary", "btn-ghost");
      // «ملفي» opens with this email ready to sign in (this tab only; never in the address)
      const email = next.rememberEmail && values(all.find((f) => f.id === next.rememberEmail) || {})[0];
      if (email) { try { sessionStorage.setItem("sanad-join-email", email); } catch (err) {} }
    }
    done.hidden = false;
    done.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  let signedMember = false; // set by memberFill: a signed-in member (the «not a member yet?» note isn't for them)
  if (meetup && !F.preview) memberFill();

  // A signed-in member (the same sign-in as «ملفي»): the meetup form starts with their details, from their own
  // profile and join answers, which only they can read (Supabase checks the sign-in). Only empty boxes are filled.
  // Not signed in: a link to sign in, which brings them back here.
  async function memberFill() {
    const SB_URL = "https://mcsykbnppqvstavcrrzd.supabase.co", SB_KEY = "sb_publishable__mkK7bbpu4SJ5B1R8_tRig_SVBFyhir"; // public by design
    const note = document.createElement("p");
    note.className = "jf-member-note";
    (form.querySelector(".jf-group") || form.firstChild).before(note);
    let stored = false;
    try { stored = !!localStorage.getItem("sb-mcsykbnppqvstavcrrzd-auth-token"); } catch (err) {}
    const signInLink = () => {
      note.innerHTML = `${bi(TEXT.memberSignIn)} <a href="account?next=${encodeURIComponent("meetup?m=" + (new URLSearchParams(location.search).get("m") || ""))}">${bi(TEXT.memberSignInBtn)}</a>`;
    };
    if (!stored) return signInLink();
    try {
      if (!window.supabase) await new Promise((ok, fail) => {
        const sc = document.createElement("script");
        sc.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.min.js";
        sc.integrity = "sha384-2zrRDgDHSYB/GN3nFW3fsZXoxEhKIr3N2h63Tc6DEOB9JJdFIu8xMJT2Cph/gBil";
        sc.crossOrigin = "anonymous"; sc.onload = ok; sc.onerror = fail;
        document.head.appendChild(sc);
      });
      const sb = window.supabase.createClient(SB_URL, SB_KEY);
      const { data: { session } } = await sb.auth.getSession();
      const user = session && session.user;
      if (!user) return signInLink();
      signedMember = true;
      const [{ data: p }, { data: j }, join] = await Promise.all([
        sb.from("profiles").select("*").eq("id", user.id).maybeSingle().then((r) => r, () => ({ data: null })),
        sb.rpc("my_join_contact").then((r) => r, () => ({ data: null })),
        fetch("data/forms/join-new.json").then((r) => r.json()).catch(() => null),
      ]);
      // the join answers are kept by their question titles
      const titles = join ? Object.fromEntries(join.groups.flatMap((g) => g.fields).map((f) => [f.id, f.label])) : {};
      const a = (id) => String((j && j.answers && j.answers[titles[id]]) || "").trim();
      const prof = p || {};
      const name = prof.name_ar || [prof.first_ar, prof.last_ar].filter(Boolean).join(" ") || [a("first_ar"), a("last_ar")].filter(Boolean).join(" ");
      const uni = prof.university || (a("institution") === "أخرى" ? a("institution_name") : a("institution"));
      const STAGE = { bachelor: "بكالوريوس", master: "ماجستير", phd: "دكتوراه", postdoc: "ما بعد الدكتوراه", faculty: "أستاذ/ة جامعي/ة", industry: "أخرى", other: "أخرى", md: "أخرى" };
      const status = a("status"), degree = a("degree"), position = a("position");
      const stage = STAGE[prof.stage] || (/طالب/.test(status) ? { "بكالوريوس": "بكالوريوس", "ماجستير": "ماجستير", "دكتوراه": "دكتوراه" }[degree]
        : /ما بعد الدكتوراه/.test(position) ? "ما بعد الدكتوراه" : /هيئة تدريسية/.test(position) ? "أستاذ/ة جامعي/ة" : status ? "أخرى" : "");
      const RENAMED = { "التخنيون": "معهد التخنيون", "الجامعة العبرية": "الجامعة العبرية في القدس", "كلية تل حاي": "جامعة تل حاي" };
      const filled = []; // the boxes filled here, emptied again by «مسح التفاصيل»
      const put = (re, value) => {
        const f = all.find((x) => re.test(x.ar || "")), el = f && form.elements[`entry.${f.id}`];
        if (!f || !value || !el) return;
        if (f.type === "radio") {
          const box = [...form.querySelectorAll(`input[name="entry.${f.id}"]`)];
          if (box.some((i) => i.checked)) return;
          const hit = box.find((i) => i.value === value);
          if (hit) { hit.checked = true; hit.dispatchEvent(new Event("change", { bubbles: true })); filled.push(hit); }
          return;
        }
        if (el.value) return;
        if (f.type === "select") {
          const v = RENAMED[value] || value, opts = [...el.options].map((o) => o.value).filter(Boolean);
          const hit = opts.find((o) => o === v) || opts.find((o) => o.includes(v) || v.includes(o)) || (opts.includes("آخر") ? "آخر" : "");
          if (!hit) return;
          el.value = hit;
        } else el.value = value;
        const again = form.querySelector(`#f${f.id}c`); // «أكّدوا البريد/الهاتف»
        if (again && !again.value) { again.value = value; filled.push(again); }
        filled.push(el);
        [el, again].forEach((x) => x && (x.dispatchEvent(new Event("input", { bubbles: true })), x.dispatchEvent(new Event("change", { bubbles: true }))));
      };
      put(/الاسم الكامل/, name);
      put(/البريد/, user.email);
      put(/الهاتف/, (j && j.phone) || prof.phone || "");
      put(/المؤسسة/, uni);
      put(/المرحلة/, stage);
      if (!filled.length) return note.remove();
      note.innerHTML = `${bi(TEXT.memberFilled)} <button type="button" class="ma-link jf-member-clear">${bi(TEXT.memberClear)}</button>`;
      note.querySelector(".jf-member-clear").addEventListener("click", () => {
        filled.forEach((x) => {
          if (x.type === "radio") x.checked = false; else x.value = "";
          x.dispatchEvent(new Event("input", { bubbles: true }));
          x.dispatchEvent(new Event("change", { bubbles: true }));
        });
        note.remove();
        const first = form.querySelector(".jf-group input:not([type=hidden])");
        if (first) first.focus();
      });
    } catch (err) { note.remove(); }
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const bad = all.filter((f) => !check(f));
    if (bad.length) {
      const first = form.querySelector(`.jf-field[data-id="${bad[0].id}"]`);
      first.scrollIntoView({ behavior: "smooth", block: "center" });
      const input = first.querySelector("input, select, textarea");
      if (input) input.focus({ preventScroll: true });
      return;
    }
    const btn = form.querySelector(".jf-submit");
    if (F.preview) {
      showDone();
      return;
    }
    btn.disabled = true;
    btn.innerHTML = bi(TEXT.sending);
    const body = new URLSearchParams();
    all.forEach((f) => {
      if (!isShown(f)) return;
      // a question's Google number: its "entry" (the join form names its questions, e.g. "first_ar"), else its id
      const name = `entry.${f.entry || f.id}`;
      if (f.joinValues) { if (values(f).length) body.append(name, values(f).join(" | ")); }
      else values(f).forEach((v) => body.append(name, v));
      if (values(f).includes(OTHER_VALUE)) body.append(`${name}.other_option_response`, otherText(f));
    });
    // Google Forms with section breaks expect every page in the history
    body.append("pageHistory", branching ? visited.join(",") : F.pageHistory);
    body.append("fvv", "1");
    // the contact form also keeps a copy in SANAD's database, for the admin page («✉️ الرسائل»): the answers of the
    // questions marked "save" (e.g. "body"), through the one database function that only adds a message
    const saveCopy = () => {
      if (F.saveTo !== "submit_contact") return Promise.resolve();
      const p = {};
      all.forEach((f) => { if (f.save && isShown(f) && values(f).length) p[f.save] = values(f).join(" | "); });
      const DB_URL = "https://mcsykbnppqvstavcrrzd.supabase.co", DB_KEY = "sb_publishable__mkK7bbpu4SJ5B1R8_tRig_SVBFyhir"; // public by design
      return fetch(`${DB_URL}/rest/v1/rpc/submit_contact`, { method: "POST", body: JSON.stringify({ p }),
        headers: { apikey: DB_KEY, Authorization: "Bearer " + DB_KEY, "Content-Type": "application/json" } }).catch(() => {}); // Google has it anyway
    };
    try {
      // Google doesn't allow reading the response cross-origin; a network error is the only failure we can see
      await Promise.all([fetch(F.action, { method: "POST", mode: "no-cors", body }), saveCopy()]);
      showDone();
    } catch (err) {
      btn.disabled = false;
      btn.innerHTML = bi(TEXT.submit);
      form.querySelector(".jf-send-error").textContent = L(F.google ? TEXT.errSend : TEXT.errSendRetry);
    }
  });

  // ---------- local meetups ----------
  // Finds the meetup from ?m=…, adapts the form to it, or shows the open meetups when it's closed.
  async function prepareMeetup() {
    let meetups = [], communities = [], meetupDefaults = [], joinForm = null;
    // «معاينة» on the admin page (&preview=1): its organisers see the page of a hidden meetup, with their own sign-in
    // (the database decides who may read it); nothing can be sent from a preview
    const wantsPreview = new URLSearchParams(location.search).has("preview");
    let token = "";
    if (wantsPreview) try { token = JSON.parse(localStorage.getItem("sb-mcsykbnppqvstavcrrzd-auth-token")).access_token || ""; } catch (e) {}
    const live = window.sanadLiveMeetups ? window.sanadLiveMeetups(4000, token) : null; // from the database (content.js); the files below are the fallback
    try {
      [{ meetups }, { communities }] = await Promise.all(["data/meetups.json", "data/communities.json"].map((u) => fetch(u, { cache: "no-cache" }).then((r) => r.json())));
      joinForm = await fetch("data/forms/join-new.json").then((r) => r.json()).catch(() => null);
      ({ meetupDefaults } = await fetch("data/meetup-defaults.json", { cache: "no-cache" }).then((r) => r.json()));
    } catch (e) {}
    const fresh = await live;
    if (fresh) ({ meetups, meetupDefaults } = fresh);
    meetups = (meetups || []).map((m) => withMeetupDefaults(m, meetupDefaults));
    // same rules as app.js and the Google Apps Script
    const slug = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "meetup";
    const uniOf = (m) => communities.find((c) => c.name.ar === m.university);
    const idOf = (m) => { if (m.id) return m.id; const c = uniOf(m); return `${m.date}-${slug(c && (c.short.en || c.name.en))}`; };
    const dayOf = (d) => { const [y, mo, da] = String(d).split("-").map(Number); return new Date(y, mo - 1, da); };
    const now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const isOpen = (m) => m.date && m.open !== false && dayOf(m.date) >= today && formsBeforeDeadline(m);
    const uniName = (m) => { const c = uniOf(m); return c ? c.short : { ar: m.university, en: m.university }; };
    const titleOf = (m) => {
      const u = uniName(m);
      return { ar: (m.title && m.title.ar) || `${TEXT.meetupDefault.ar} ${u.ar}`, en: (m.title && m.title.en) || `${TEXT.meetupDefault.en} ${u.en || u.ar}`, he: (m.title && m.title.he) || `${TEXT.meetupDefault.he} ${u.he || u.en || u.ar}` };
    };
    const fmt = (d, opts) => ({ ar: dayOf(d).toLocaleDateString("ar-PS-u-nu-latn", opts), en: dayOf(d).toLocaleDateString("en-GB", opts), he: dayOf(d).toLocaleDateString("he-IL", opts) });
    const join = (parts, sep) => ({ ar: parts.map((x) => (typeof x === "object" ? x.ar : x)).filter(Boolean).join(sep), en: parts.map((x) => (typeof x === "object" ? x.en || x.ar : x)).filter(Boolean).join(sep), he: parts.map((x) => (typeof x === "object" ? x.he || x.en || x.ar : x)).filter(Boolean).join(sep) });

    const id = new URLSearchParams(location.search).get("m");
    const m = meetups.find((x) => idOf(x) === id && (isOpen(x) || (token && fresh)));
    if (m && wantsPreview) F.preview = true;
    if (!m) {
      const open = meetups.filter(isOpen).sort((a, b) => a.date.localeCompare(b.date));
      document.getElementById("formKicker").innerHTML = bi(F.kicker);
      document.getElementById("formTitle").innerHTML = bi(F.title);
      document.getElementById("formIntro").innerHTML = bi(wantsPreview ? TEXT.meetupPreviewNo : TEXT.meetupClosed);
      root.innerHTML = open.length
        ? `<p>${bi(TEXT.meetupOthers)}</p><div class="actions">${open.map((x) => `<a class="btn btn-ghost" href="meetup?m=${esc(idOf(x))}">${bi(join([titleOf(x), fmt(x.date, { day: "numeric", month: "long" })], " · "))}</a>`).join("")}</div>`
        : `<p class="muted">${bi(TEXT.meetupNone)}</p><a class="btn btn-primary" href="program-communities">${bi({ ar: "عن اللقاءات المحلية", en: "About local meetups", he: "על המפגשים המקומיים" })}</a>`;
      return null;
    }

    const title = titleOf(m);
    F.title = title;
    if (m.description && (m.description.ar || m.description.en)) F.intro = { ar: m.description.ar || m.description.en, en: m.description.en || m.description.ar, he: m.description.he || "" };
    // The single Google Form has text questions that each meetup turns into the right choices:
    // meetup code (filled in), university, how they attend, food, and an optional poll.
    // The values sent are Arabic, because the Apps Script reads them (keep them in sync with Code.gs).
    const opt = (o) => ({ value: o.ar || o.en, ar: o.ar || o.en, en: o.en || o.ar, he: o.he || "" });
    const food = (m.food || []).filter((o) => o && (o.ar || o.en));
    const host = uniName(m);
    const attend = [{ value: "وجاهيًا", ar: "وجاهيًا", en: "In person", he: "פרונטלית" }];
    if (m.entryPermit) attend.push({ value: "وجاهيًا وأحتاج إذن دخول", ar: `وجاهيًا، وأحتاج إذن دخول إلى ${host.ar}`, en: `In person, and I need an entry permit to ${host.en || host.ar}`, he: `פרונטלית, וצריך/ה אישור כניסה ל${host.he || host.en || host.ar}` });
    if (m.mode === "hybrid") attend.push({ value: "عبر Zoom", ar: "عبر Zoom", en: "On Zoom", he: "בזום" });
    const pollOpts = ((m.poll && m.poll.options) || []).filter((o) => o && (o.ar || o.en));
    F.groups.forEach((g) => {
      g.fields = g.fields.filter((f) => {
        if (/رمز اللقاء|meetup code/i.test(f.ar)) { f.fixed = id; return true; }
        if (/المجال/.test(f.ar)) return false; // «المجال / القسم»: not asked at meetups
        // the stage «أخرى» reads «آخر» (the value sent stays the Google Form's own option)
        if (/المرحلة/.test(f.ar)) f.options = (f.options || []).map((o) => (o.ar === "أخرى" ? { ...o, ar: "آخر" } : o));
        if (/المؤسسة|institution/i.test(f.ar)) {
          // the meetup's university first, then the ones with a SANAD community, then every other institution
          // of the join form (its list, «آخر» last)
          f.type = "select"; f.required = true; f.hint = null; // (the Google Form's own note isn't for people)
          const listed = joinForm ? (joinForm.groups.flatMap((g) => g.fields).find((x) => x.id === "institution") || {}).options || [] : [];
          const opts = [];
          const add = (o) => { if (o.value && !opts.some((x) => x.value === o.value)) opts.push(o); };
          const ofCommunity = (c) => ({ value: c.name.ar, ar: c.name.ar, en: c.name.en || c.name.ar, he: c.name.he || "" });
          const hostC = communities.find((c) => c.name.ar === m.university);
          add(hostC ? ofCommunity(hostC) : { value: m.university, ar: host.ar || m.university, en: host.en || "", he: host.he || "" });
          // a joint meetup: its partner universities next
          (m.partners || []).forEach((u) => { const c = communities.find((x) => x.name.ar === u); add(c ? ofCommunity(c) : { value: u, ar: u, en: u, he: "" }); });
          communities.forEach((c) => add(ofCommunity(c)));
          listed.forEach((o) => add({ value: o.value, ar: o.ar || o.value, en: o.en || o.value, he: o.he || "" }));
          if (!opts.some((o) => o.value === "آخر")) add({ value: "آخر", ar: "آخر", en: "Other", he: "אחר" });
          f.options = opts;
          return true;
        }
        if (/كيف ستحضر|attend/i.test(f.ar)) {
          if (m.mode === "online") { f.fixed = "عبر Zoom"; return true; }
          if (attend.length === 1) { f.fixed = attend[0].value; return true; }
          f.type = "radio"; f.required = true; f.hint = null; f.options = attend;
          return true;
        }
        if (/الطعام|طعام|food/i.test(f.ar)) {
          // foodMode: "none" | "single" (one meal, yes or no) | "choices" (pick one, each with its own price)
          const mode = m.foodMode || (food.length ? "choices" : "none");
          if (mode === "none" || !food.length) return false;
          const money = (p) => { p = String(p || "").trim(); return !p ? "" : /[^\d.,\s]/.test(p) ? p : `${p} ₪`; };
          const priced = (o) => { const x = opt(o), pr = money(o.price); return pr ? { ...x, ar: `${x.ar} (${pr})`, en: `${x.en} (${pr})`, he: x.he ? `${x.he} (${pr})` : "" } : x; };
          f.type = "radio"; f.required = true;
          f.hint = m.foodNote && (m.foodNote.ar || m.foodNote.en) ? m.foodNote : null;
          if (mode === "single") {
            const meal = priced(food[0]);
            f.options = [{ value: opt(food[0]).value, ar: `نعم: ${meal.ar}`, en: `Yes: ${meal.en}`, he: meal.he ? `כן: ${meal.he}` : `Yes: ${meal.en}` },
              { value: "بدون طعام", ar: "لا، بدون طعام", en: "No, no food for me", he: "לא, בלי אוכל" }];
          } else {
            f.options = food.map(priced).concat([{ value: "بدون طعام", ar: "بدون طعام", en: "No food for me", he: "בלי אוכל" }]);
          }
          return true;
        }
        if (/تصويت|poll/i.test(f.ar)) {
          if (!pollOpts.length) return false;
          const q = m.poll.question && (m.poll.question.ar || m.poll.question.en) ? m.poll.question : { ar: "تصويت", en: "Poll" };
          Object.assign(f, { type: "checkbox", required: false, joinValues: true, hint: null, ar: q.ar || q.en, en: q.en || q.ar, he: q.he || "", options: pollOpts.map(opt) });
          return true;
        }
        return true;
      });
    });
    // with a choice of Zoom, the food question shows only to those who come in person
    const fields = F.groups.flatMap((g) => g.fields);
    const how = fields.find((f) => /كيف ستحضر|attend/i.test(f.ar) && f.type === "radio");
    const meal = fields.find((f) => /الطعام|طعام|food/i.test(f.ar) && f.type === "radio");
    if (how && meal && how.options.some((o) => o.value === "عبر Zoom")) meal.showIf = { id: how.id, value: how.options.filter((o) => o.value !== "عبر Zoom").map((o) => o.value) };
    F.groups = F.groups.filter((g) => g.fields.length);

    const when = join([fmt(m.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" }), [m.start, m.end].filter(Boolean).join("–")], " · ");
    const where = m.mode === "online" ? join([uniName(m), TEXT.zoomOnly], " · ") : join([uniName(m), m.place, ...(m.mode === "hybrid" ? [TEXT.zoomToo] : [])], " · ");
    // Google Calendar "add event" link (Israel time)
    const stamp = (t) => `${m.date.replace(/-/g, "")}T${(t || "00:00").replace(":", "")}00`;
    const cal = new URLSearchParams({ action: "TEMPLATE", text: title.ar, ctz: "Asia/Jerusalem", location: where.ar, details: "https://sanad-community.org/meetup?m=" + id });
    const next = dayOf(m.date); next.setDate(next.getDate() + 1);
    const allDayEnd = `${next.getFullYear()}${String(next.getMonth() + 1).padStart(2, "0")}${String(next.getDate()).padStart(2, "0")}`;
    cal.set("dates", m.start ? `${stamp(m.start)}/${stamp(m.end || m.start)}` : `${m.date.replace(/-/g, "")}/${allDayEnd}`);
    return {
      calendarUrl: `https://calendar.google.com/calendar/render?${cal}`,
      payUrl: /^https?:\/\//.test(m.paymentLink || "") ? m.paymentLink : "",
      // what a person pays: the entry fee + the meal they chose (the same sum as the confirmation email)
      due: (meal) => {
        const num = (p) => parseFloat(String(p || "").replace(/[^\d.]/g, "")) || 0;
        const o = meal && meal !== "بدون طعام" ? (m.food || []).find((x) => x && (x.ar || x.en) === meal) : null;
        return num(m.price) + num(o && o.price);
      },
      infoHtml: `${/^https:\/\/[^\s"'<>]+$/.test(m.poster || "") ? `<img class="meetup-poster" src="${esc(m.poster)}" alt="${esc(title.ar)}">` : ""}<div class="meetup-details">
        <p><strong>${bi(TEXT.when)}</strong> ${bi(when)}</p>
        <p><strong>${bi(TEXT.where)}</strong> ${bi(where)}</p>
        ${m.price ? `<p><strong>${bi(TEXT.fee)}</strong> ${esc(/[^\d.,\s]/.test(String(m.price)) ? m.price : m.price + " ₪")}</p>` : ""}
        ${m.deadline ? `<p><strong>${bi(TEXT.deadline)}</strong> ${bi(fmt(m.deadline, { day: "numeric", month: "long" }))}${m.deadlineTime ? `، <span dir="ltr">${esc(m.deadlineTime)}</span>` : ""}</p>` : ""}
      </div>`,
    };
  }
})();
