/*
  SANAD member directory (members.html) and member account (account.html).
  Data, logins and photos live in Supabase.
  The key below is the public "publishable" key: it is meant to be in the website. Access is
  controlled by the database rules, so a member can only change their own profile.
*/
(async function () {
  const BASE = (() => { try { return new URL(".", document.currentScript.src).href; } catch (e) { return ""; } })();
  const SUPABASE_URL = "https://mcsykbnppqvstavcrrzd.supabase.co";
  const SUPABASE_KEY = "sb_publishable__mkK7bbpu4SJ5B1R8_tRig_SVBFyhir";
  const root = document.getElementById("membersApp");
  // without #membersApp (the join page) this file only lends the profile card: window.SanadProfile, below
  const cardOnly = !root;
  if (!cardOnly && !window.supabase) return;
  // Hidden until switched on in data/site.json (or its opening date)
  const preview = new URLSearchParams(location.search).has("preview");
  if (!preview && !cardOnly) {
    let md = {};
    try { md = (await (await fetch("data/site.json", { cache: "no-cache" })).json()).memberDirectory || {}; } catch (e) {}
    const open = md.enabled || (md.openOn && new Date() >= new Date(md.openOn + "T00:00:00"));
    if (!open) {
      const soon = { ar: "دليل أعضاء سند قادم قريبًا 🌿", en: "The SANAD member directory is coming soon 🌿" };
      const soonText = { ar: "نعمل على مساحة يتعرّف فيها أعضاء سند على بعضهم البعض. تابعونا!", en: "We're building a space for SANAD members to find each other. Stay tuned!" };
      const lang = document.documentElement.lang === "ar" ? "ar" : "en";
      document.getElementById("membersTitle").textContent = soon[lang];
      document.getElementById("membersIntro").textContent = soonText[lang];
      root.innerHTML = '<a class="btn btn-primary" href="./">' + (lang === "en" ? "Back to home" : "العودة إلى الرئيسية") + "</a>";
      return;
    }
  }
  const sb = cardOnly ? null : window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  const mode = cardOnly ? "card" : root.dataset.mode; // "directory" | "account" (| "card": the join page)

  // ---------- text ----------
  const T = {
    dirTitle: { ar: "دليل أعضاء سند", en: "SANAD member directory" },
    dirIntro: { ar: "تعرّفوا على الباحثات والباحثين في مجتمع سند، وابحثوا حسب المجال أو الجامعة أو المرحلة الأكاديمية.", en: "Meet the researchers of the SANAD community and search by field, university or academic stage." },
    accTitle: { ar: "حسابي", en: "My account" },
    accIntro: { ar: "سجّلوا الدخول برمز يصل إلى بريدكم الإلكتروني، ثم أنشئوا ملفكم في دليل الأعضاء أو عدّلوه.", en: "Sign in with a code sent to your email, then create or edit your profile in the member directory." },
    search: { ar: "ابحثوا بالاسم أو المجال أو الاهتمامات…", en: "Search by name, field or interests…" },
    fArea: { ar: "المجال", en: "Field", he: "תחום" },
    fInterest: { ar: "الاهتمامات البحثية", en: "Research interests", he: "תחומי עניין" },
    fUni: { ar: "الجامعة", en: "University", he: "מוסד" },
    fStage: { ar: "المرحلة", en: "Stage", he: "שלב" },
    fAbroad: { ar: "خارج البلاد", en: "Abroad", he: "בחו״ל" },
    fLooking: { ar: "يبحث عن", en: "Looking for", he: "מחפשים" },
    fSearch: { ar: "ابحثوا في القائمة…", en: "Search the list…", he: "חפשו ברשימה…" },
    fClear: { ar: "مسح", en: "Clear", he: "ניקוי" },
    fClearAll: { ar: "✕ مسح كل الفلاتر", en: "✕ Clear all filters", he: "✕ ניקוי כל המסננים" },
    fNone: { ar: "لا نتائج", en: "No matches", he: "אין תוצאות" },
    count: { ar: "عضوًا وعضوة", en: "members" },
    none: { ar: "لا توجد نتائج.", en: "No results." },
    cardNote: { ar: "لم يُكمل/تُكمل ملفه/ا بعد.", en: "Profile not completed yet.", he: "הפרופיל עדיין לא הושלם." },
    savedFilter: { ar: "المحفوظون", en: "Saved", he: "שמורים" },
    noneSaved: { ar: "لم تحفظوا أحدًا بعد. اضغطوا ♡ على بطاقة لحفظها هنا.", en: "You haven't saved anyone yet. Tap ♡ on a card to keep it here.", he: "עוד לא שמרתם אף אחד. לחצו ♡ על כרטיס כדי לשמור אותו כאן." },
    saveP: { ar: "حفظ", en: "Save", he: "שמירה" },
    savedP: { ar: "محفوظ", en: "Saved", he: "נשמר" },
    empty: { ar: "لا توجد ملفات منشورة بعد. كونوا أول من ينضم!", en: "No profiles yet. Be the first to join!" },
    myHidden: { ar: "ملفكم لا يظهر هنا لأنه مخفي. يمكنكم اختيار من يراه في «ملفي».", en: "Your profile isn't shown here because it's hidden. You can choose who sees it in My profile.", he: "הפרופיל שלכם לא מוצג כאן כי הוא מוסתר. אפשר לבחור מי רואה אותו ב«הפרופיל שלי»." },
    myMembers: { ar: "ملفكم يظهر لأعضاء سند فقط. يمكنكم نشره للجميع من «ملفي».", en: "Your profile is shown to SANAD members only. You can make it public in My profile.", he: "הפרופיל שלכם מוצג לחברי סנד בלבד. אפשר לפרסם אותו לכולם ב«הפרופיל שלי»." },
    myPending: { ar: "ملفكم قيد المراجعة، وسيظهر هنا بعد موافقة فريق سند.", en: "Your profile is under review and will appear here once approved." },
    myAccount: { ar: "حسابي", en: "My account" },
    joinDir: { ar: "أضيفوا ملفكم", en: "Add your profile" },
    membersOnly: { ar: "الدليل لأعضاء مجتمع سند فقط، أي لمن سجّل في استمارة الانضمام. ادخلوا بنفس البريد الذي سجّلتم به.", en: "The directory is only for SANAD members, meaning people who filled in the join form. Sign in with the email you registered with.", he: "המדריך מיועד לחברי סנד בלבד, כלומר למי שמילאו את טופס ההצטרפות. היכנסו עם האימייל שנרשמתם איתו." },
    dirMembersOnly: { ar: "إضافة ملف إلى الدليل لأعضاء مجتمع سند فقط، أي لمن سجّل في استمارة الانضمام.", en: "Adding a profile is only for SANAD members, meaning people who filled in the join form.", he: "הוספת פרופיל למדריך מיועדת לחברי סנד בלבד, כלומר למי שמילאו את טופס ההצטרפות." },
    notJoined: { ar: "لم تسجّلوا بعد؟", en: "Not registered yet?", he: "עוד לא נרשמתם?" },
    joinForm: { ar: "استمارة الانضمام إلى سند", en: "SANAD join form", he: "טופס ההצטרפות לסנד" },
    email: { ar: "البريد الإلكتروني", en: "Email" },
    sendCode: { ar: "أرسلوا لي رمز الدخول", en: "Send me a sign-in code" },
    codeSent: { ar: "أرسلنا رمزًا من 8 أرقام إلى", en: "We sent an 8-digit code to", he: "שלחנו קוד בן 8 ספרות אל" },
    orLink: { ar: "إن وصلكم رابط بدل الرمز، اضغطوا عليه وستعودون إلى هنا مسجّلين الدخول.", en: "If you received a link instead of a code, click it and you'll come back here signed in." },
    code: { ar: "رمز الدخول", en: "Sign-in code" },
    verify: { ar: "دخول", en: "Sign in" },
    otherEmail: { ar: "استخدام بريد آخر", en: "Use another email" },
    resend: { ar: "إعادة إرسال الرمز", en: "Resend code" },
    signOut: { ar: "تسجيل الخروج", en: "Sign out" },
    signedInAs: { ar: "مسجّل/ة الدخول بـ", en: "Signed in as" },
    createTitle: { ar: "إنشاء ملفي", en: "Create my profile" },
    editTitle: { ar: "ملفي", en: "My profile" },
    statusPending: { ar: "ملفكم قيد المراجعة، وسيظهر في الدليل بعد موافقة فريق سند.", en: "Your profile is under review and will appear in the directory once approved." },
    statusApproved: { ar: "ملفكم موافَق عليه.", en: "Your profile is approved." },
    viewDir: { ar: "عرض الدليل", en: "View directory" },
    nameAr: { ar: "الاسم بالعربية", en: "Name in Arabic" },
    nameEn: { ar: "الاسم بالإنجليزية", en: "Name in English" },
    firstAr: { ar: "الاسم الشخصي بالعربية", en: "First name in Arabic", he: "שם פרטי בערבית" },
    lastAr: { ar: "اسم العائلة بالعربية", en: "Last name in Arabic", he: "שם משפחה בערבית" },
    firstEn: { ar: "الاسم الشخصي بالإنجليزية", en: "First name in English", he: "שם פרטי באנגלית" },
    lastEn: { ar: "اسم العائلة بالإنجليزية", en: "Last name in English", he: "שם משפחה באנגלית" },
    kwPlaceholder: { ar: "e.g. Molecular Biology", en: "e.g. Molecular Biology", he: "e.g. Molecular Biology" },
    kwHint: { ar: "كلمات مفتاحية بالإنجليزية، مثل Google Scholar (حتى 5). اختاروا من القائمة أو اكتبوا جديدة واضغطوا Enter.", en: "Keywords in English, like on Google Scholar (up to 5). Pick from the list or type a new one and press Enter.", he: "מילות מפתח באנגלית, כמו ב־Google Scholar (עד 5). בחרו מהרשימה או כתבו חדשה ולחצו Enter." },
    kwNew: { ar: "إضافة «%s»", en: "Add “%s”", he: "הוספת „%s”" },
    kwMax: { ar: "وصلتم إلى الحدّ الأقصى", en: "That's the most you can add", he: "הגעתם למקסימום" },
    kwRemove: { ar: "إزالة", en: "Remove", he: "הסרה" },
    university: { ar: "الجامعة / المؤسسة", en: "University / institution" },
    uniOther: { ar: "اسم المؤسسة بالإنجليزية", en: "Institution name, in English", he: "שם המוסד באנגלית" },
    stage: { ar: "المرحلة الحالية", en: "Current stage", he: "השלב הנוכחי" },
    company: { ar: "الشركة (بالإنجليزية)", en: "Company", he: "חברה (באנגלית)" },
    jobTitle: { ar: "المسمّى الوظيفي (بالإنجليزية)", en: "Job title", he: "תפקיד (באנגלית)" },
    field: { ar: "التخصص بالتحديد", en: "Specialization", he: "התמחות" },
    fieldHint: { ar: "بالإنجليزية: اختاروا من القائمة أو اكتبوا تخصصكم، مثلًا: Neuroscience", en: "In English: pick from the list or type it, e.g. Neuroscience", he: "באנגלית: בחרו מהרשימה או כתבו, למשל: Neuroscience" },
    enNote: { ar: "ملفكم في الدليل بالإنجليزية، واسمكم بالعربية يظهر تحت اسمكم بالإنجليزية. لذلك اكتبوا كل التفاصيل بالإنجليزية.", en: "Your directory profile is in English, with your Arabic name under your English one, so please write everything in English.", he: "הפרופיל במדריך הוא באנגלית, והשם בערבית מופיע מתחת לשם באנגלית, לכן כתבו את כל הפרטים באנגלית." },
    interests: { ar: "الاهتمامات البحثية", en: "Research interests", he: "תחומי עניין מחקריים" },
    outside: { ar: "خارج البحث", en: "Outside research", he: "מחוץ למחקר" },
    outsideHint: { ar: "هوايات واهتمامات خارج البحث، بالإنجليزية (حتى 5). اختاروا من القائمة أو اكتبوا جديدة واضغطوا Enter.", en: "Hobbies and interests outside research, in English (up to 5). Pick from the list or type a new one and press Enter.", he: "תחביבים ותחומי עניין מחוץ למחקר, באנגלית (עד 5). בחרו מהרשימה או כתבו חדש ולחצו Enter." },
    outsidePh: { ar: "e.g. Hiking", en: "e.g. Hiking", he: "e.g. Hiking" },
    bio: { ar: "نبذة قصيرة بالإنجليزية", en: "Short bio, in English", he: "כמה מילים עליך, באנגלית" },
    errEnglish: { ar: "يرجى الكتابة بالإنجليزية", en: "Please write in English", he: "נא לכתוב באנגלית" },
    errArabic: { ar: "يرجى الكتابة بالعربية", en: "يرجى الكتابة بالعربية", he: "נא לכתוב בערבית" },
    photo: { ar: "صورة شخصية", en: "Profile photo" },
    photoHint: { ar: "تُقصّ تلقائيًا إلى مربّع.", en: "Cropped to a square automatically." },
    choosePhoto: { ar: "اختيار صورة", en: "Choose photo" },
    linkedin: { ar: "رابط لينكدإن", en: "LinkedIn link" },
    website: { ar: "موقع شخصي", en: "Personal website" },
    scholar: { ar: "رابط Google Scholar", en: "Google Scholar link" },
    cv: { ar: "رابط للسيرة الذاتية (CV)", en: "Link to your CV" },
    contactTitle: { ar: "أزرار التواصل في ملفي", en: "Contact buttons on my profile", he: "כפתורי יצירת קשר בפרופיל שלי" },
    contactHint: { ar: "يُرجى مشاركة طريقة واحدة على الأقل ليتواصل معكم أعضاء سند: البريد الإلكتروني، أو واتساب، أو لينكدإن.", en: "Please provide at least one way for fellow SANAD members to reach you: email, WhatsApp, or LinkedIn.", he: "אנא שתפו לפחות דרך אחת שבה חברי סנד יוכלו ליצור איתכם קשר: אימייל, וואטסאפ או לינקדאין." },
    contactHint2: { ar: "أنتم تختارون ما تشاركونه. كل معلومة تواصل عليها علامة «يظهر في ملفي» ستكون ظاهرة لكل من يستطيع رؤية ملفكم.", en: "You choose what to share. Any contact information marked “Show on my profile” will be visible to everyone who has access to your profile.", he: "אתם בוחרים מה לשתף. כל פרט התקשרות שמסומן «מוצג בפרופיל שלי» יהיה גלוי לכל מי שיש לו גישה לפרופיל שלכם." },
    contactNeeded: { ar: "اختاروا طريقة واحدة على الأقل للتواصل معكم، وضعوا عليها علامة «يظهر في ملفي».", en: "Choose at least one way to reach you and tick «Show on my profile» for it.", he: "בחרו לפחות דרך אחת ליצירת קשר וסמנו לה «מוצג בפרופיל שלי»." },
    phone: { ar: "رقم هاتف (زرّ واتساب)", en: "Phone (WhatsApp)" },
    instagram: { ar: "حساب إنستغرام", en: "Instagram account" },
    btnEmail: { ar: "البريد", en: "Email" },
    btnWhatsApp: { ar: "واتساب", en: "WhatsApp" },
    btnCall: { ar: "اتصال", en: "Call" },
    fieldArea: { ar: "المجال", en: "Field", he: "תחום" },
    allAreas: { ar: "كل المجالات", en: "All fields", he: "כל התחומים" },
    allOf: { ar: "كل", en: "All of", he: "כל" },
    otherFields: { ar: "مجالات أخرى", en: "Other fields", he: "תחומים אחרים" },
    specSearch: { ar: "اختاروا أو ابحثوا، مثلًا: Immunology", en: "Pick or search, e.g. Immunology", he: "בחרו או חפשו, למשל: Immunology" },
    specOther: { ar: "آخر: اكتبوا تخصصكم", en: "Other: type your own", he: "אחר: כתבו בעצמכם" },
    specUse: { ar: "استخدام «%s»", en: "Use “%s”", he: "שימוש ב„%s”" },
    specType: { ar: "اكتبوا تخصصكم بالإنجليزية", en: "Type your specialization in English", he: "כתבו את ההתמחות באנגלית" },
    areaSearch: { ar: "اختاروا أو ابحثوا، مثلًا: أعصاب", en: "Pick or search, e.g. neuroscience", he: "בחרו או חפשו, למשל: מוח" },
    areaNone: { ar: "لم نجد مجالًا بهذا الاسم. اختاروا الأقرب، أو «مجال آخر».", en: "No field by that name. Pick the closest, or \"Another field\".", he: "לא מצאנו תחום בשם הזה. בחרו את הקרוב ביותר, או \"תחום אחר\"." },
    volunteer: { ar: "متطوّع/ة في سند", en: "SANAD volunteer", he: "מתנדב/ת בסנד" },
    copyLink: { ar: "نسخ رابط الملف", en: "Copy profile link", he: "העתקת קישור לפרופיל" },
    copied: { ar: "نُسخ الرابط ✓", en: "Link copied ✓", he: "הקישור הועתק ✓" },
    share: { ar: "مشاركة الملف", en: "Share profile", he: "שיתוף הפרופיל" },
    myLink: { ar: "رابط ملفك للمشاركة:", en: "Your profile link to share:", he: "הקישור לפרופיל שלך:" },
    cvHint: { ar: "مثلًا ملف PDF في Google Drive، بمشاركة «كل من لديه الرابط».", en: "For example a PDF on Google Drive, shared with \"anyone with the link\"." },
    cvBtn: { ar: "السيرة الذاتية (CV)", en: "CV" },
    degrees: { ar: "الخلفية الأكاديمية", en: "Academic background" },
    degreesHint: { ar: "بالإنجليزية. للألقاب التي فيها بحث: المرشد/ة وجملة قصيرة عن البحث. اتركوا فارغًا ما لا ينطبق، ولِلَقب ما زلتم تدرسونه اختاروا «حتى الآن».", en: "In English. For degrees with research: the supervisor and one short sentence about the research. Leave empty what doesn't apply; for a degree you're still doing, choose «Present».", he: "באנגלית. לתארים עם מחקר: המנחה ומשפט קצר על המחקר. השאירו ריק מה שלא רלוונטי; לתואר שאתם עדיין לומדים בחרו «עד היום»." },
    degreeBa: { ar: "اللقب الأول", en: "Bachelor's", he: "תואר ראשון" },
    degreeMa: { ar: "اللقب الثاني (الماجستير)", en: "Master's", he: "תואר שני" },
    degreePhd: { ar: "اللقب الثالث (الدكتوراه)", en: "PhD", he: "דוקטורט" },
    degreePostdoc: { ar: "ما بعد الدكتوراه", en: "Postdoc", he: "פוסט־דוקטורט" },
    degInstitution: { ar: "المؤسسة", en: "Institution", he: "מוסד" },
    instAbroad: { ar: "مؤسسة خارج البلاد", en: "Institution abroad", he: "מוסד בחו״ל" },
    instAbroadType: { ar: "اسم المؤسسة، مثلًا: University of Cambridge", en: "Institution name, e.g. University of Cambridge", he: "שם המוסד, למשל: University of Cambridge" },
    degField: { ar: "المجال", en: "Field", he: "תחום" },
    degSpec: { ar: "التخصص (اختياري)", en: "Specialization (optional)", he: "התמחות (לא חובה)" },
    degSupervisor: { ar: "المرشد/ة", en: "Supervisor", he: "מנחה" },
    degHost: { ar: "المختبر / الباحث/ة المستضيف/ة", en: "Lab / host (PI)", he: "מעבדה / חוקר/ת מארח/ת" },
    degYears: { ar: "السنوات", en: "Years", he: "שנים" },
    degResearch: { ar: "عن البحث، بجملة", en: "The research, in one sentence", he: "על המחקר, במשפט אחד (באנגלית)" },
    expTitle: { ar: "الخبرة البحثية", en: "Research experience", he: "ניסיון מחקרי" },
    expHint: { ar: "بالإنجليزية. الخبرة في مجال البحث فقط، مثلًا: R&D في شركة، مساعد/ة بحث، إدارة مختبر. حتى 5.", en: "In English. Research experience only, e.g. R&D at a company, research assistant, lab manager. Up to 5.", he: "באנגלית. ניסיון מחקרי בלבד, למשל: R&D בחברה, עוזר/ת מחקר, ניהול מעבדה. עד 5." },
    expRole: { ar: "الدور", en: "Role", he: "תפקיד" },
    expOrg: { ar: "الشركة أو المختبر", en: "Company or lab", he: "חברה או מעבדה" },
    degDirect: { ar: "مسار مباشر للدكتوراه", en: "Direct PhD track", he: "מסלול ישיר לדוקטורט" },
    degNoThesis: { ar: "ماجستير بدون أطروحة", en: "No thesis (coursework master's)", he: "תואר שני ללא תזה" },
    rowMissing: { ar: "عبّئوا الحقول المعلّمة بـ *، أو اتركوا هذا الصندوق فارغًا.", en: "Please fill in the boxes marked *, or leave this one empty.", he: "מלאו את השדות המסומנים ב־*, או השאירו את התיבה ריקה." },
    degMdPhd: { ar: "برنامج MD-PhD", en: "MD-PhD program", he: "תוכנית MD-PhD" },
    degMd: { ar: "طب (MD)", en: "Medicine (MD)", he: "רפואה (MD)" },
    degreeMd: { ar: "الطب (MD)", en: "MD (Medicine)", he: "רפואה (MD)" },
    degDouble: { ar: "تخصص مزدوج", en: "Double major", he: "חוג כפול" },
    degField2: { ar: "المجال الثاني", en: "Second field", he: "תחום שני" },
    degCoSup: { ar: "+ إضافة مرشد/ة مشارك/ة", en: "+ Add co-supervisor", he: "+ הוספת מנחה נוסף/ת" },
    degCoHost: { ar: "+ إضافة مستضيف/ة مشارك/ة", en: "+ Add co-host", he: "+ הוספת מארח/ת נוסף/ת" },
    degSup2: { ar: "المرشد/ة المشارك/ة", en: "Co-supervisor", he: "מנחה נוסף/ת" },
    degHost2: { ar: "المستضيف/ة المشارك/ة", en: "Co-host", he: "מארח/ת נוסף/ת" },
    expAbroad: { ar: "خارج البلاد", en: "Abroad", he: "בחו״ל" },
    expCountryNeeded: { ar: "اكتبوا الدولة.", en: "Please write the country.", he: "כתבו את המדינה." },
    expSector: { ar: "أين؟", en: "Where?", he: "איפה?" },
    expSummary: { ar: "عن العمل، بجملة", en: "The work, in one sentence", he: "על העבודה, במשפט אחד (באנגלית)" },
    yearFrom: { ar: "من سنة", en: "From", he: "משנה" },
    yearTo: { ar: "حتى سنة", en: "To", he: "עד שנה" },
    yearNow: { ar: "حتى الآن", en: "Present", he: "עד היום" },
    month: { ar: "الشهر", en: "Month", he: "חודש" },
    monthOpt: { ar: "الشهر اختياري: يكفي اختيار السنة.", en: "The month is optional: the year is enough.", he: "החודש לא חובה: מספיק לבחור שנה." },
    supTitle: { ar: "اللقب", en: "Title", he: "תואר" },
    showLink: { ar: "يظهر في ملفي", en: "Show on my profile", he: "מוצג בפרופיל שלי" },
    joinFillHint: { ar: "وجدنا إجاباتكم في استمارة الانضمام.", en: "We found your join form answers.", he: "מצאנו את התשובות שלכם בטופס ההצטרפות." },
    joinFill: { ar: "عبّئوا الحقول الفارغة منها", en: "Fill the empty fields from them", he: "מלאו מהן את השדות הריקים" },
    fromJoin: { ar: "عبّأنا لكم ما كتبتموه في استمارة الانضمام. راجِعوه وأكملوا الباقي.", en: "We filled in what you wrote in the join form. Check it and complete the rest.", he: "מילאנו את מה שכתבתם בטופס ההצטרפות. בדקו והשלימו את השאר." },
    secAbout: { ar: "عنكم", en: "About you", he: "עליכם" },
    secStudy: { ar: "الدراسة والبحث", en: "Studies and research", he: "לימודים ומחקר" },
    secLinks: { ar: "الروابط", en: "Links", he: "קישורים" },
    country: { ar: "الدولة (بالإنجليزية)", en: "Country", he: "מדינה (באנגלית)" },
    city: { ar: "المدينة (بالإنجليزية)", en: "City", he: "עיר (באנגלית)" },
    secLooking: { ar: "أبحث عن…", en: "Looking for…", he: "מחפשים…" },
    lookingHint: { ar: "اختياري. يظهر في ملفكم، ويمكن لأعضاء سند البحث عنه في الدليل.", en: "Optional. Shown on your profile, and SANAD members can search for it in the directory.", he: "לא חובה. מוצג בפרופיל, וחברי סנד יכולים לחפש לפיו במדריך." },
    secShow: { ar: "الظهور في الدليل", en: "Showing in the directory", he: "הצגה במדריך" },
    linksHint: { ar: "تظهر أزرارًا في ملفكم.", en: "They show as buttons on your profile.", he: "יוצגו ככפתורים בפרופיל שלכם." },
    bioPh: { ar: "e.g. PhD student studying how cells respond to stress. I enjoy teaching and mentoring.", en: "e.g. PhD student studying how cells respond to stress. I enjoy teaching and mentoring.", he: "e.g. PhD student studying how cells respond to stress. I enjoy teaching and mentoring." },
    addAnother: { ar: "+ لقب آخر من هذا النوع", en: "+ Another one of these", he: "+ עוד תואר מהסוג הזה" },
    addLevel: { ar: "+ إضافة", en: "+ Add", he: "+ הוספה" },
    errLinkedin: { ar: "يبدو أن هذا ليس رابط لينكدإن (linkedin.com/in/…)", en: "This doesn't look like a LinkedIn link (linkedin.com/in/…)", he: "זה לא נראה כמו קישור ללינקדאין (linkedin.com/in/…)" },
    errScholar: { ar: "يبدو أن هذا ليس رابط Google Scholar (scholar.google.com/…)", en: "This doesn't look like a Google Scholar link (scholar.google.com/…)", he: "זה לא נראה כמו קישור ל־Google Scholar (scholar.google.com/…)" },
    errUrl: { ar: "يرجى كتابة رابط صحيح", en: "Please enter a valid link", he: "נא לכתוב קישור תקין" },
    doneOf: { ar: "اكتمال ملفكم", en: "Your profile is complete", he: "הפרופיל הושלם" },
    nextStep: { ar: "الخطوة التالية:", en: "Next:", he: "הצעד הבא:" },
    tipPhoto: { ar: "أضيفوا صورة ليتعرّف عليكم الأعضاء", en: "add a photo so members can recognize you", he: "הוסיפו תמונה כדי שהחברים יכירו אתכם" },
    tipNames: { ar: "أكملوا الاسم بالعربية والإنجليزية", en: "complete your name in Arabic and English", he: "השלימו את השם בערבית ובאנגלית" },
    tipStudy: { ar: "اختاروا الجامعة والمرحلة والمجال", en: "choose your university, stage and field", he: "בחרו מוסד, שלב ותחום" },
    tipInterests: { ar: "أضيفوا اهتماماتكم البحثية", en: "add your research interests", he: "הוסיפו תחומי עניין מחקריים" },
    tipBio: { ar: "اكتبوا نبذة قصيرة", en: "write a short bio", he: "כתבו כמה מילים עליכם" },
    tipDegrees: { ar: "أضيفوا لقبًا في الخلفية الأكاديمية", en: "add a degree to your academic background", he: "הוסיפו תואר לרקע האקדמי" },
    tipLinks: { ar: "أضيفوا رابطًا (لينكدإن، Google Scholar، أو موقع)", en: "add a link (LinkedIn, Google Scholar or a website)", he: "הוסיפו קישור (לינקדאין, Google Scholar או אתר)" },
    allDone: { ar: "ملفكم كامل 🎉", en: "Your profile is complete 🎉", he: "הפרופיל שלכם מלא 🎉" },
    previewTitle: { ar: "👁 هكذا سيظهر ملفك", en: "👁 How your profile will look", he: "👁 כך ייראה הפרופיל שלך" },
    previewJump: { ar: "👁 شاهدوا كيف سيظهر ملفكم", en: "👁 See how your profile will look", he: "👁 ראו איך ייראה הפרופיל" },
    expAdd: { ar: "+ إضافة خبرة", en: "+ Add experience", he: "+ הוספת ניסיון" },
    contactEmail: { ar: "بريد للتواصل (يظهر في ملفك)", en: "Contact email" },
    visibility: { ar: "من يرى ملفي؟", en: "Who can see my profile?", he: "מי רואה את הפרופיל שלי?" },
    // the basic profile is part of SANAD membership: shown at least to members; "hidden" is for admins only
    visHint: { ar: "الملف الأساسي جزء من العضوية في سند، فسند قائم على التعارف والتشبيك والدعم المتبادل. نوصي بإتاحته للجميع لتسهيل الوصول إليكم.", en: "The basic profile is part of SANAD membership, since SANAD is about getting to know each other, networking and mutual support. We recommend showing it to everyone, so people can reach you more easily.", he: "הפרופיל הבסיסי הוא חלק מהחברות בסנד, כי סנד מבוססת על היכרות, נטוורקינג ותמיכה הדדית. אנחנו ממליצים להציג אותו לכולם, כדי שיהיה קל יותר להגיע אליכם." },
    visMembers: { ar: "أعضاء سند فقط: يظهر لأعضاء المجتمع المسجّلين في دليل الأعضاء", en: "SANAD members only: shown to registered community members in the members directory", he: "חברי סנד בלבד: מוצג לחברי הקהילה הרשומים במדריך החברים" },
    visHidden: { ar: "مخفي: لا يظهر لأحد", en: "Hidden: not shown to anyone", he: "מוסתר: לא מוצג לאף אחד" },
    visPublic: { ar: "الجميع (موصى به): يظهر لكل من يزور دليل الأعضاء على موقع سند", en: "Everyone (recommended): shown to anyone who visits the members directory on the SANAD site", he: "כולם (מומלץ): מוצג לכל מי שמבקר במדריך החברים באתר סנד" },
    visChoose: { ar: "اختاروا من يرى ملفكم.", en: "Please choose who can see your profile.", he: "בחרו מי רואה את הפרופיל שלכם." },
    confirmDelete: { ar: "هل أنتم متأكدون من حذف هذا الملف من الدليل؟", en: "Delete this profile from the directory?" }, // (admins only: members cannot delete their own profile)
    consent: { ar: "أوافق على ظهور هذه المعلومات في دليل أعضاء سند، لأعضاء المجتمع أو للجميع حسب اختياري، وأعلم أنه يمكنني تعديلها في أي وقت، ولحذفها أتواصل مع فريق سند.", en: "I agree to these details being shown in the SANAD members directory, to community members or to everyone as I choose, and know I can edit them at any time, and can contact the SANAD team to have them deleted.", he: "אני מסכים/ה שהפרטים האלה יוצגו במדריך החברים של סנד, לחברי הקהילה או לכולם לפי בחירתי, וידוע לי שאפשר לערוך אותם בכל עת, ולמחיקתם לפנות לצוות סנד." },
    save: { ar: "حفظ", en: "Save" },
    saving: { ar: "جارٍ الحفظ…", en: "Saving…" },
    saved: { ar: "تم الحفظ ✓", en: "Saved ✓" },
    required: { ar: "حقل مطلوب", en: "Required" },
    optional: { ar: "اختياري", en: "Optional" },
    errGeneric: { ar: "حدث خطأ. حاولوا مرة أخرى.", en: "Something went wrong. Please try again." },
    errCode: { ar: "الرمز غير صحيح أو انتهت صلاحيته.", en: "The code is wrong or has expired." },
    errEmail: { ar: "يرجى كتابة بريد إلكتروني صحيح.", en: "Please enter a valid email." },
    errConsent: { ar: "يرجى الموافقة على نشر المعلومات.", en: "Please confirm your consent." },
    errRate: { ar: "طلبات كثيرة. انتظروا قليلًا ثم حاولوا مجددًا.", en: "Too many requests. Please wait a bit and try again." },
    adminTitle: { ar: "بانتظار الموافقة", en: "Awaiting approval" },
    adminNone: { ar: "لا توجد ملفات بانتظار الموافقة.", en: "No profiles awaiting approval." },
    approve: { ar: "موافقة", en: "Approve" },
    reject: { ar: "حذف", en: "Delete" },
    manageAll: { ar: "إدارة كل الأعضاء", en: "Manage all members" },
  };
  const STAGES = {
    // where they are now: «دكتوراه» is a PhD student (someone who finished is a postdoc, faculty, in industry…)
    bachelor: { ar: "طالب/ة بكالوريوس", en: "Bachelor's student", he: "סטודנט/ית לתואר ראשון" },
    md: { ar: "طالب/ة طب", en: "Medical student", he: "סטודנט/ית לרפואה" },
    master: { ar: "طالب/ة ماجستير", en: "Master's student", he: "סטודנט/ית לתואר שני" },
    phd: { ar: "طالب/ة دكتوراه", en: "PhD student", he: "דוקטורנט/ית" },
    postdoc: { ar: "باحث/ة ما بعد الدكتوراه", en: "Postdoctoral researcher", he: "פוסט־דוקטורנט/ית" },
    faculty: { ar: "عضو/ة هيئة تدريسية", en: "Faculty member", he: "חבר/ת סגל" },
    industry: { ar: "أعمل في القطاع الخاص", en: "Works in industry", he: "עובד/ת בתעשייה" },
    other: { ar: "آخر", en: "Other", he: "אחר" },
  };
  const LOOKING = {
    ma: { ar: "فرصة ماجستير", en: "Master's position", he: "משרת תואר שני" },
    phd: { ar: "فرصة دكتوراه", en: "PhD position", he: "משרת דוקטורט" },
    postdoc: { ar: "فرصة ما بعد الدكتوراه", en: "Postdoc position", he: "משרת פוסט־דוקטורט" },
    job: { ar: "عمل في القطاع الخاص", en: "Job in industry", he: "עבודה בתעשייה" },
  };
  const SECTORS = { academia: { ar: "أكاديميا", en: "Academia", he: "אקדמיה" }, industry: { ar: "قطاع خاص", en: "Industry", he: "תעשייה" } };
  // the line under the name: stage and institution; in industry, the job and the company
  const nowLine = (p) => p.stage === "industry" && p.company
    ? (p.job_title ? `${p.job_title} at ${p.company}` : `Works in industry · ${p.company}`)
    : [p.stage !== "other" && STAGES[p.stage] && STAGES[p.stage].en, uniEn(p.university)].filter(Boolean).join(" · ");
  const placeOf = (p) => [p.city, p.country].filter(Boolean).join(", ");
  const lookingOf = (p) => arr(p.looking_for).filter((k) => k in LOOKING);
  // fields: a fixed list based on the OECD Fields of Science and Technology (FOS 2007), grouped by area,
  // so the directory can filter by them; the free-text «field» holds the exact specialization
  // (data/fields.json, the join form's field list, is a copy of this one: change both)
  const AREA_GROUPS = [
    { key: "nat", label: { ar: "العلوم الطبيعية", en: "Natural sciences", he: "מדעי הטבע" }, items: {
      math: { ar: "الرياضيات", en: "Mathematics", he: "מתמטיקה" },
      cs: { ar: "علوم الحاسوب", en: "Computer science", he: "מדעי המחשב" },
      phys: { ar: "الفيزياء والفلك", en: "Physics & astronomy", he: "פיזיקה ואסטרונומיה" },
      chem: { ar: "الكيمياء", en: "Chemistry", he: "כימיה" },
      earth: { ar: "علوم الأرض والبيئة", en: "Earth & environmental sciences", he: "מדעי כדור הארץ והסביבה" },
      bio: { ar: "علوم الأحياء", en: "Biological sciences", he: "מדעי הביולוגיה" },
      nat_other: { ar: "علوم طبيعية أخرى", en: "Other natural sciences", he: "מדעי טבע אחרים" } } },
    { key: "eng", label: { ar: "الهندسة والتكنولوجيا", en: "Engineering & technology", he: "הנדסה וטכנולוגיה" }, items: {
      civil: { ar: "الهندسة المدنية", en: "Civil engineering", he: "הנדסה אזרחית" },
      elec: { ar: "الهندسة الكهربائية والإلكترونية", en: "Electrical & electronic engineering", he: "הנדסת חשמל ואלקטרוניקה" },
      mech: { ar: "الهندسة الميكانيكية", en: "Mechanical engineering", he: "הנדסת מכונות" },
      chemeng: { ar: "الهندسة الكيميائية", en: "Chemical engineering", he: "הנדסה כימית" },
      materials: { ar: "هندسة المواد", en: "Materials engineering", he: "הנדסת חומרים" },
      biomed: { ar: "الهندسة الطبية الحيوية", en: "Biomedical engineering", he: "הנדסה ביו־רפואית" },
      enveng: { ar: "الهندسة البيئية", en: "Environmental engineering", he: "הנדסת סביבה" },
      biotech: { ar: "التكنولوجيا الحيوية", en: "Biotechnology", he: "ביוטכנולוגיה" },
      nano: { ar: "تكنولوجيا النانو", en: "Nanotechnology", he: "ננוטכנולוגיה" },
      eng_other: { ar: "هندسة أخرى (مثلًا الصناعة والإدارة)", en: "Other engineering (e.g. industrial)", he: "הנדסה אחרת (למשל תעשייה וניהול)" } } },
    { key: "med", label: { ar: "العلوم الطبية والصحية", en: "Medical & health sciences", he: "מדעי הרפואה והבריאות" }, items: {
      basicmed: { ar: "العلوم الطبية الأساسية", en: "Basic medicine", he: "רפואה בסיסית" },
      clinical: { ar: "الطب السريري", en: "Clinical medicine", he: "רפואה קלינית" },
      health: { ar: "علوم الصحة (تمريض، صحة عامة…)", en: "Health sciences (nursing, public health…)", he: "מדעי הבריאות (סיעוד, בריאות הציבור…)" } } },
    { key: "agri", label: { ar: "العلوم الزراعية والبيطرية", en: "Agricultural & veterinary sciences", he: "חקלאות ווטרינריה" }, items: {
      agri: { ar: "الزراعة والغذاء", en: "Agriculture & food", he: "חקלאות ומזון" },
      vet: { ar: "الطب البيطري وعلوم الحيوان", en: "Veterinary & animal science", he: "וטרינריה ומדעי בעלי חיים" } } },
    { key: "oth", label: { ar: "أخرى", en: "Other", he: "אחר" }, items: {
      other: { ar: "مجال آخر", en: "Another field", he: "תחום אחר" } } },
  ];
  // (the social sciences and humanities were taken off the list on 2026-12-12, as SANAD is about science and
  // technology; profiles that chose one still show its name)
  const OLD_AREAS = { social: { ar: "العلوم الاجتماعية", en: "Social sciences", he: "מדעי החברה" },
      humanities: { ar: "العلوم الإنسانية", en: "Humanities", he: "מדעי הרוח" } };
  const AREAS = Object.assign({}, ...AREA_GROUPS.map((g) => g.items), OLD_AREAS);
  // extra words people may type when searching for their field (Arabic, English, Hebrew)
  const AREA_WORDS = {
    math: "رياضيات احصاء إحصاء statistics math מתמטיקה סטטיסטיקה",
    cs: "حاسوب حاسب برمجة بيانات ذكاء اصطناعي تعلم الآلة سايبر شبكات computer software data ai machine learning cyber מחשב תוכנה נתונים בינה",
    phys: "فيزياء فلك بصريات كم physics astronomy astrophysics optics quantum פיזיקה אסטרונומיה",
    chem: "كيمياء chemistry כימיה",
    earth: "جيولوجيا ارض أرض مناخ محيطات طقس geology climate ocean atmosphere גיאולוגיה אקלים",
    bio: "احياء أحياء بيولوجيا اعصاب أعصاب دماغ وراثة جينات خلايا ميكروبيولوجيا نبات حيوان بيئة biology neuroscience brain genetics cell microbiology ecology ביולוגיה מוח גנטיקה",
    nat_other: "علوم اخرى أخرى other",
    civil: "مدنية بناء انشاءات إنشاءات مواصلات civil construction אזרחית",
    elec: "كهرباء كهربائية الكترونيات إلكترونيات اتصالات electrical electronics communication חשמל אלקטרוניקה",
    mech: "ميكانيكا ميكانيكية طيران فضاء mechanical aerospace aeronautics מכונות אווירונאוטיקה",
    chemeng: "كيميائية chemical engineering הנדסה כימית",
    materials: "مواد materials חומרים",
    biomed: "طبية حيوية biomedical ביו רפואית",
    enveng: "بيئية مياه environmental water סביבה מים",
    biotech: "تكنولوجيا حيوية biotech biotechnology ביוטכנולוגיה",
    nano: "نانو nano ננו",
    eng_other: "صناعة ادارة إدارة صناعية industrial management תעשייה וניהול",
    basicmed: "ادوية أدوية صيدلة صيدلانية علم الأدوية تشريح فسيولوجيا مناعة اعصاب أعصاب pharmacology pharmacy immunology physiology neuroscience רוקחות פרמקולוגיה",
    clinical: "طب طبيب جراحة سريري medicine clinical surgery doctor רפואה",
    health: "تمريض صحة عامة علاج طبيعي تغذية nursing public health physiotherapy nutrition סיעוד בריאות",
    agri: "زراعة غذاء اغذية أغذية agriculture food חקלאות מזון",
    vet: "بيطري حيوان veterinary animal וטרינריה",
    social: "علم نفس اقتصاد تربية تعليم اجتماع سياسة psychology economics education sociology פסיכולוגיה כלכלה חינוך",
    humanities: "تاريخ فلسفة لغات أدب لغة history philosophy languages literature היסטוריה פילוסופיה",
    other: "اخر آخر other אחר",
  };
  // Arabic without diacritics and with one form of alef / ta marbuta / ya, so "علوم الاحياء" finds "علوم الأحياء"
  const fold = (t) => String(t || "").toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");
  const areaText = (k) => fold([AREAS[k].ar, AREAS[k].en, AREAS[k].he, AREA_WORDS[k], groupOf(k) ? [groupOf(k).label.ar, groupOf(k).label.en, groupOf(k).label.he].join(" ") : ""].join(" "));
  const groupOf = (k) => AREA_GROUPS.find((g) => k in g.items);
  const areaLabel = (k) => (AREAS[k] ? L(AREAS[k]) : "");
  // a short, stable link per profile: members.html?p=<first 8 characters of the id>
  // a profile's own link: the English name and the start of its id (two people with the same name get different
  // links), e.g. members.html?p=lina-haddad-3f9a1c2e ; older links with only the id still work
  const profileKey = (p) => [String(p.name_en || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40), p.id.slice(0, 8)].filter(Boolean).join("-");
  const profileLink = (p) => `${location.origin}${location.pathname.replace(/[^/]*$/, "")}members?p=${profileKey(p)}`;
  // the «متطوّع/ة في سند» badge: hidden, members only, or everyone, as set on the admin page (public.site_settings)
  let showBadge = false;
  const badgeHtml = (p, en) => (showBadge && (p.badges || []).includes("volunteer") ? `<span class="md-badge">🙋 ${esc(en ? T.volunteer.en : L(T.volunteer))}</span>` : "");
  // the same institutions as the join form (data/forms/join-new.json); older names are read as the new ones
  const UNIVERSITIES = ["جامعة بار إيلان", "جامعة بن غوريون", "معهد التخنيون", "جامعة تل أبيب", "جامعة تل حاي", "جامعة حيفا", "جامعة رايخمان", "الجامعة العبرية في القدس", "الجامعة المفتوحة", "معهد وايزمان للعلوم", "كلية أورط براودة للهندسة", "جامعة خارج البلاد"];
  const UNI_RENAMED = { "التخنيون": "معهد التخنيون", "الجامعة العبرية": "الجامعة العبرية في القدس", "كلية تل حاي": "جامعة تل حاي" };
  const uniName = (u) => UNI_RENAMED[u] || u;
  // Profiles are in English (2026-12-12): the university's English name, for the directory
  const UNI_EN = { "جامعة بار إيلان": "Bar-Ilan University", "جامعة بن غوريون": "Ben-Gurion University of the Negev", "معهد التخنيون": "Technion – Israel Institute of Technology",
    "جامعة تل أبيب": "Tel Aviv University", "جامعة تل حاي": "Tel-Hai University", "جامعة حيفا": "University of Haifa", "جامعة رايخمان": "Reichman University", "الجامعة العبرية في القدس": "Hebrew University of Jerusalem",
    "الجامعة المفتوحة": "Open University of Israel", "معهد وايزمان للعلوم": "Weizmann Institute of Science", "كلية أورط براودة للهندسة": "ORT Braude College of Engineering", "جامعة خارج البلاد": "Abroad" };
  const uniEn = (u) => UNI_EN[uniName(u)] || u || "";
  const enUni = (s) => { let t = String(s || ""); Object.keys(UNI_RENAMED).concat(Object.keys(UNI_EN)).sort((a, b) => b.length - a.length).forEach((a) => { t = t.split(a).join(uniEn(a)); }); return t.replace(/،\s*/g, ", "); };
  const OTHER = "__other__", ABROAD = "جامعة خارج البلاد";

  const lang = () => (["en", "he"].includes(document.documentElement.lang) ? document.documentElement.lang : "ar");
  // Hebrew falls back to English, then Arabic
  // «ملفي» is all in English, like the profile it makes (only the Arabic name is typed in Arabic)
  let enOnly = false;
  const L = (o) => { if (!o) return ""; if (enOnly) return o.en || o.ar; const l = lang(); return o[l] || (l !== "ar" && o.en) || o.ar; };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const joinNote = (o) => `<p class="ma-members-only">${bi(o)} ${bi(T.notJoined)} <a href="join">${bi(T.joinForm)}</a></p>`;
  const bi = (o) => (enOnly ? `<span data-ar="${esc(L(o))}" data-en="${esc(L(o))}" data-he="${esc(L(o))}">${esc(L(o))}</span>`
    : `<span data-ar="${esc(o.ar)}" data-en="${esc(o.en)}" data-he="${esc(o.he || "")}">${esc(L(o))}</span>`);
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
  // contact button icons (line drawings in the site's style; WhatsApp in its own green so it's recognised at a glance)
  const ICONS = {
    share: '<path d="M4 13v6a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-6"/><path d="M12 15V3M7.5 7.5L12 3l4.5 4.5"/>',
    email: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5L12 13l8.5-6.5"/>',
    whatsapp: '<path d="M20.5 11.8a8.6 8.6 0 0 1-12.7 7.6L3.5 20.5l1.2-4.1a8.6 8.6 0 1 1 15.8-4.6z"/>' +
      '<path d="M9.1 8.1c.3-.4.8-.4 1 0l.8 1.7c.1.3.1.6-.2.8l-.5.5c.5 1.2 1.5 2.2 2.7 2.7l.5-.5c.2-.2.5-.3.8-.2l1.7.8c.4.2.4.7 0 1-.6.6-1.5.8-2.3.6-2.6-.6-4.6-2.6-5.2-5.2-.2-.8.1-1.6.7-2.2z" fill="currentColor" stroke="none"/>',
    phone: '<path d="M5.2 4h3.3l1.6 4.1-2.1 1.3a11.3 11.3 0 0 0 6.6 6.6l1.3-2.1 4.1 1.6v3.3a1.6 1.6 0 0 1-1.7 1.6A16.6 16.6 0 0 1 3.6 5.7 1.6 1.6 0 0 1 5.2 4z"/>',
    instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".8" fill="currentColor"/>',
    linkedin: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 10.5V17M8 7.5v.01M12 17v-6.5M12 13.5c0-1.7 1-3 2.5-3s2.5 1 2.5 3V17"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z"/>',
    cv: '<path d="M7 3h7l4 4v14H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M14 3v4h4M9 12h6M9 15.5h6"/>',
  };
  const ic = (k) => `<svg class="md-ic md-ic-${k}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k]}</svg>`;

  const safeUrl = (u) => (/^https?:\/\//i.test(u || "") ? u : u ? `https://${u}` : "");
  const name = (p) => (lang() !== "ar" && p.name_en) || p.name_ar || p.name_en || "";
  new MutationObserver(() => {
    document.querySelectorAll("#membersApp [data-ar], .members-hero [data-ar]").forEach((el) => { el.textContent = L(el.dataset); });
    document.querySelectorAll("#membersApp [data-ph-ar]").forEach((el) => { el.placeholder = el.dataset["ph" + (lang() === "ar" ? "Ar" : "En")]; });
    if (mode === "directory" && cache) drawDirectory();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });

  const title = document.getElementById("membersTitle"), intro = document.getElementById("membersIntro");
  // the directory is still growing (not everyone who joined has a profile yet): the site's own «in development» badge
  if (title) title.innerHTML = mode === "account" ? bi(T.accTitle)
    : `${bi(T.dirTitle)} <span class="badge badge-forming md-title-badge">${bi({ ar: "قيد التطوير", en: "In development", he: "בפיתוח" })}</span>`;
  if (intro) intro.innerHTML = bi(mode === "account" ? T.accIntro : T.dirIntro);

  const { data: { session } } = cardOnly ? { data: {} } : await sb.auth.getSession();
  let user = session && session.user;

  const avatar = (p, cls) => p.photo_url
    ? `<img class="${cls}" src="${esc(p.photo_url)}" alt="" loading="lazy">`
    : `<span class="${cls} md-initial">${esc((p.name_en || p.name_ar || "").trim().charAt(0).toUpperCase())}</span>`; // (profiles are in English)
  const stageLabel = (s) => (STAGES[s] ? L(STAGES[s]) : "");
  // degrees with research (in detail) and research experience: lists of small objects
  const DEG_LEVELS = [["ma", "degreeMa"], ["phd", "degreePhd"], ["postdoc", "degreePostdoc"]];
  const ALL_LEVELS = [["ba", "degreeBa"], ...DEG_LEVELS];
  // each link can be hidden from the profile (hidden_links: "linkedin", "scholar", "website", "cv")
  const LINKS = ["linkedin", "scholar", "website", "cv"];
  // «3 أعضاء وعضوات», «11 عضوًا وعضوة»: the Arabic noun after a number changes with the number
  const countText = (n) => {
    if (lang() !== "ar") return `${n} ${L(T.count)}`;
    const r = n % 100;
    return n === 1 ? "عضو واحد" : n === 2 ? "عضوان" : r >= 3 && r <= 10 ? `${n} أعضاء وعضوات` : `${n} ${T.count.ar}`;
  };
  const linkShown = (p, k) => !!p[k] && !arr(p.hidden_links).includes(k);
  // the contact email and phone have the same «يظهر في ملفي» box, but an unticked one is not saved at all
  // (so it can never be shown); the box then offers the email and phone from the join form, ready to tick
  let contactSuggest = {};
  const contactBox = (p, k) => `<label class="ma-showlink"><input type="checkbox" name="show_${k}" ${p[k] ? "checked" : ""}> ${bi(T.showLink)}</label>`;
  const contactVal = (form, k) => (form[`show_${k}`].checked && (form[k].value || "").trim()) || null;
  // years as two parts (from, to; to may be "now"); older entries kept them in one "2019–2023" text
  const yearsOf = (x) => {
    if (x.from || x.to) return [x.from || "", x.to || ""];
    const mm = String(x.years || "").match(/(\d{4})?\s*[–-]?\s*(\d{4}|now|present)?/i) || [];
    return [mm[1] || "", /now|present/i.test(mm[2] || "") ? "now" : mm[2] || ""];
  };
  // months are optional: "Oct 2021 – Jul 2023" with them, "2021–2023" without
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const yearsText = (x) => {
    const [f, t] = yearsOf(x), mon = (m) => MONTHS[+m - 1] || "";
    const a = [mon(f && x.from_m), f].filter(Boolean).join(" "), b = t === "now" ? "Present" : [mon(t && x.to_m), t].filter(Boolean).join(" ");
    return [a, b].filter(Boolean).join(x.from_m || x.to_m ? " – " : "–");
  };
  // supervisor's title (Dr. / Prof.) apart from the name; older entries had it in the name
  const supOf = (x) => {
    if (x.supervisor_title != null) return [x.supervisor_title, x.supervisor || ""];
    const mm = String(x.supervisor || "").match(/^\s*(prof|dr)\.?\s+(.*)$/i);
    return mm ? [mm[1].toLowerCase() === "prof" ? "Prof." : "Dr.", mm[2]] : ["", x.supervisor || ""];
  };
  const supText = (x) => supOf(x).filter(Boolean).join(" ");
  const splitName = (full) => { const t = String(full || "").trim(), i = t.indexOf(" "); return i < 0 ? [t, ""] : [t.slice(0, i), t.slice(i + 1)]; };
  const arr = (v) => (Array.isArray(v) ? v : []);
  const hasLetters = (s) => /[\u0590-\u05FF\u0600-\u06FF]/.test(s || "");
  // a name in one script: Arabic or English letters (spaces, hyphens, apostrophes and dots allowed)
  const SCRIPTS = { ar: /^[\u0600-\u06FF\u0750-\u077F\s'’\-.]+$/, en: /^[A-Za-z\u00C0-\u024F\s'’\-.]+$/ };
  const degreesHtml = (p) => {
    const degs = arr(p.degrees), rows = [];
    // newest kind first (postdoc, PhD, master's, bachelor's); two of a kind: the later one first
    ALL_LEVELS.slice().reverse().forEach(([lv, t]) => {
      const mine = degs.filter((x) => x.level === lv).sort((a, b) => (yearsOf(b)[0] || "0").localeCompare(yearsOf(a)[0] || "0"));
      mine.forEach((d) => rows.push(`<div class="md-deg"><p><strong>${esc(d.md ? "MD" : d.mdphd ? "MD-PhD" : T[t].en)}${d.direct ? " (direct track)" : ""}</strong>${[[uniEn(d.institution), d.country].filter(Boolean).join(", "), yearsText(d)].filter(Boolean).map((x) => ` · <span dir="auto">${esc(x)}</span>`).join("")}</p>
        ${d.field || d.spec || d.supervisor ? `<p class="muted">${[(d.field || d.spec) && `<span dir="auto">${esc([[d.field, d.field2].filter(Boolean).join(" & "), d.spec].filter(Boolean).join(" · "))}</span>`, d.supervisor && `${esc(d.supervisor2 ? (lv === "postdoc" ? "Hosts" : "Supervisors") : (lv === "postdoc" ? T.degHost : T.degSupervisor).en)}: <span dir="auto">${esc([supText(d), d.supervisor2 && [d.sup2_title, d.supervisor2].filter(Boolean).join(" ")].filter(Boolean).join(", "))}</span>`].filter(Boolean).join(" · ")}</p>` : ""}
        ${d.research ? `<p dir="ltr" class="md-deg-research">${esc(d.research)}</p>` : ""}</div>`));
      if (!mine.length && lv !== "postdoc" && p[`degree_${lv}`]) rows.push(`<div class="md-deg"><p><strong>${esc(T[t].en)}</strong> · <span dir="auto">${esc(p[`degree_${lv}`])}</span></p></div>`); // (older profiles)
    });
    const exp = arr(p.experience).map((x) => `<div class="md-deg"><p><strong dir="auto">${esc(x.role || "")}</strong>${x.sector in SECTORS ? ` <span class="md-sector">${esc(SECTORS[x.sector].en)}</span>` : ""}${[[x.org, x.country].filter(Boolean).join(", "), yearsText(x)].filter(Boolean).map((y) => ` · <span dir="auto">${esc(y)}</span>`).join("")}</p>
      ${x.summary ? `<p dir="ltr" class="md-deg-research">${esc(x.summary)}</p>` : ""}</div>`);
    return (rows.length ? `<div class="md-degrees"><h3>🎓 ${esc(T.degrees.en)}</h3>${rows.join("")}</div>` : "") +
      (exp.length ? `<div class="md-degrees"><h3>🔬 ${esc(T.expTitle.en)}</h3>${exp.join("")}</div>` : "");
  };
  const degreesText = (p) => [...arr(p.degrees), ...arr(p.experience)].map((d) => Object.values(d).join(" ")).join(" ");

  // the join page shows an example profile (and can show a live preview of its answers; forms.js) with this same card
  if (cardOnly) { window.SanadProfile = { body: profileBody, fromAnswers: fromJoinAnswers }; return; }

  // ======================================================================
  // Directory
  // ======================================================================
  let cache = null;
  let me = null;
  // «♥»: the members this person saved (their own private list; null when not signed in), and «show only them»
  let saved = null, savedOnly = false, cardsSavable = false;
  const isCardId = (id) => /^c[0-9a-f]{15}$/.test(String(id || ""));
  async function loadDirectory() {
    root.innerHTML = `<p class="muted">…</p>`;
    if (user) {
      const r = await sb.from("profiles").select("*").eq("id", user.id).maybeSingle();
      me = r.data;
    }
    const { data, error } = await sb.from("profiles").select("*").eq("approved", true).in("visibility", ["members", "public"]).order("name_ar"); // members-only ones reach members only (the database decides)
    if (error) { root.innerHTML = `<p class="lead">${bi(T.errGeneric)}</p>`; return; }
    // a profile saved before the «المجال» box existed has only its specialization: guess the area from it
    // (a specialization from the list, else a field's first word in it, e.g. "Theoretical computer science" → Computer science)
    let specs = [];
    try { specs = await (await fetch("data/specializations.json")).json(); } catch (e) {}
    const guessArea = (field) => {
      const f = String(field || "").trim().toLowerCase();
      if (!f) return "";
      const s = specs.find((x) => [x.en, x.ar, x.he].some((n) => String(n || "").toLowerCase() === f));
      if (s && s.area in AREAS) return s.area;
      const hit = Object.keys(AREAS).find((k) => { const w = String(AREAS[k].en || "").toLowerCase().split(/[\s&,]+/)[0]; return w.length > 3 && f.includes(w); });
      return hit || "";
    };
    cache = (data || []).map((p) => ({ ...p, university: uniName(p.university), field_area: p.field_area || guessArea(p.field) }));
    if (user) {
      const r = await sb.from("saved_profiles").select("profile_id");
      saved = r.error ? null : new Set((r.data || []).map((x) => x.profile_id));
      // saved basic cards too (until the person saves «ملفي»; then they move to the profile by themselves)
      const rc = saved ? await sb.from("saved_cards").select("card_id") : { error: true };
      cardsSavable = !rc.error;
      if (cardsSavable) (rc.data || []).forEach((x) => saved.add(x.card_id));
    }
    // basic cards made from the join form (until the person saves «ملفي»): a new member's is shown to everyone,
    // older ones to members only (the database decides: 2026-12-join-cards.sql)
    {
      const st = await sb.from("site_settings").select("value").eq("key", "show_volunteer_badge").maybeSingle().then((r) => r, () => ({}));
      // true = everyone, "members" = signed-in SANAD members only, anything else = hidden
      const v = st && st.data && st.data.value;
      showBadge = v === true || (v === "members" && !!user && !!(await sb.rpc("is_member").then((r) => r.data, () => false)));
    }
    {
      const { data: cards } = await sb.rpc("directory_cards").then((r) => r, () => ({}));
      (cards || []).forEach((c) => cache.push({ ...c.card, id: c.id, approved: true, visibility: c.is_public ? "public" : "members", updated_at: c.created_at, university: uniName(c.card.university), _card: true }));
      // order: people with a photo first, then the rest; each group shuffled with a seed that changes once a day,
      // so nobody is always on top (filters and search keep this order)
      const day = new Date().toISOString().slice(0, 10);
      const rank = (p) => { let h = 2166136261; for (const ch of day + (p.id || "")) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
      cache.forEach((p) => { p._rank = rank(p); });
      cache.sort((a, b) => !!b.photo_url - !!a.photo_url || a._rank - b._rank);
    }
    root.innerHTML = `
      <div class="md-toolbar">
        <input type="search" class="md-search" data-ph-ar="${esc(T.search.ar)}" data-ph-en="${esc(T.search.en)}" placeholder="${esc(L(T.search))}">
        <a class="btn btn-primary btn-small" href="account${preview ? "?preview=1" : ""}">${user ? bi(T.myAccount) : bi(T.joinDir)}</a>
      </div>
      <div class="md-filters"></div>
      ${user ? "" : joinNote(T.dirMembersOnly)}
      <p class="md-note"></p>
      <p class="md-count muted"></p>
      <div class="md-grid"></div>`;
    root.querySelector(".md-search").addEventListener("input", drawDirectory);
    drawFilters();
    filterEvents();
    root.querySelector(".md-grid").addEventListener("click", (e) => {
      const card = e.target.closest(".md-card");
      if (card) openProfile(cache.find((p) => p.id === card.dataset.id));
    });
    drawDirectory();
    // a shared profile link (members.html?p=…) opens that profile
    // an admin's «👁 معاينة» (admin page): the profile it left, shown once, exactly as the directory shows it
    if (new URLSearchParams(location.search).has("look")) {
      let p = null;
      try { p = JSON.parse(localStorage.getItem("sanad-look") || "null"); localStorage.removeItem("sanad-look"); } catch (e) {}
      if (p && p.id) { openProfile({ ...p, university: uniName(p.university) }); try { history.replaceState(null, "", location.pathname); } catch (e) {} return; }
    }
    const want = new URLSearchParams(location.search).get("p");
    if (want) {
      const key = want.toLowerCase().split("-").pop();
      let p = key.length >= 6 && cache.find((x) => x.id.startsWith(key));
      // a basic card's link (the welcome email's) after the person saved «ملفي»: the profile that replaced it
      if (!p && /^c[0-9a-f]{7}$/.test(key)) {
        const { data: pid } = await sb.rpc("profile_for_card", { prefix: key }).then((r) => r, () => ({}));
        p = pid && cache.find((x) => x.id === pid);
      }
      openProfile(p);
    }
  }

  // Filters: several choices in each (a profile matches any of them), and all the filters together
  const FILTERS = [
    ["area", T.fArea, (p) => (p.field_area in AREAS ? [p.field_area] : [])],
    ["interest", T.fInterest, (p) => (p.interests || "").split(/[,،]/).map((s) => s.trim()).filter(Boolean)],
    ["uni", T.fUni, (p) => (p.university ? [p.university] : [])],
    ["stage", T.fStage, (p) => (p.stage in STAGES ? [p.stage] : [])],
    ["looking", T.fLooking, lookingOf],
    ["abroad", T.fAbroad, (p) => (p.country ? [p.country] : [])],
  ];
  const chosen = Object.fromEntries(FILTERS.map(([k]) => [k, new Set()]));
  const fKey = (k, v) => (k === "interest" ? v.toLowerCase() : v); // (interests: the same word in any case)
  const fLabel = (k, v) => (k === "area" ? L(AREAS[v]) : k === "stage" ? L(STAGES[v]) : k === "looking" ? L(LOOKING[v]) : v);
  // a filter's choices: what the profiles have, with how many have each
  function filterOptions(k) {
    const get = FILTERS.find((f) => f[0] === k)[2], counts = new Map(), names = new Map();
    cache.forEach((p) => new Set(get(p).map((v) => fKey(k, v))).forEach((key) => counts.set(key, (counts.get(key) || 0) + 1)));
    // (the spelling shown: the first one with capitals, "Computer Vision" rather than "computer vision")
    cache.forEach((p) => get(p).forEach((v) => { const key = fKey(k, v), had = names.get(key); if (!had || (had === had.toLowerCase() && v !== v.toLowerCase())) names.set(key, v); }));
    // stages, fields and universities: the whole list always (0 = nobody yet); interests: the words in use
    let keys = [...counts.keys()];
    if (k === "stage") keys = Object.keys(STAGES);
    else if (k === "looking") keys = Object.keys(LOOKING);
    else if (k === "area") keys = AREA_GROUPS.flatMap((g) => Object.keys(g.items)).concat(Object.keys(OLD_AREAS).filter((a) => counts.has(a)));
    else if (k === "uni") keys = [...UNIVERSITIES, ...keys.filter((u) => !UNIVERSITIES.includes(u)).sort()];
    else keys.sort((a, b) => counts.get(b) - counts.get(a) || names.get(a).localeCompare(names.get(b)));
    return keys.map((key) => ({ key, label: fLabel(k, names.get(key) || key), n: counts.get(key) || 0, group: k === "area" && groupOf(key) ? L(groupOf(key).label) : "" }));
  }
  function drawFilters() {
    const box = root.querySelector(".md-filters");
    const active = FILTERS.some(([k]) => chosen[k].size) || savedOnly;
    box.innerHTML = (saved ? `<button type="button" class="md-filter-btn md-saved-toggle${savedOnly ? " is-on" : ""}" aria-pressed="${savedOnly}">${savedOnly ? "♥" : "♡"} ${bi(T.savedFilter)} <span class="md-filter-n">${saved.size}</span></button>` : "") + FILTERS.map(([k, label]) => {
      const n = chosen[k].size, opts = filterOptions(k);
      return `<div class="md-filter" data-k="${k}"><button type="button" class="md-filter-btn${n ? " is-on" : ""}" aria-expanded="false">${bi(label)}${n ? ` <span class="md-filter-n">${n}</span>` : ""} <span aria-hidden="true">▾</span></button>
        <div class="md-filter-panel" hidden>${opts.length > 8 ? `<input type="search" class="md-filter-search" placeholder="${esc(L(T.fSearch))}">` : ""}
          <div class="md-filter-list">${opts.map((o, i) => `${o.group && o.group !== (opts[i - 1] || {}).group ? `<p class="md-filter-group">${esc(o.group)}</p>` : ""}<label class="md-filter-opt${o.n ? "" : " is-empty"}"><input type="checkbox" value="${esc(o.key)}" ${chosen[k].has(o.key) ? "checked" : ""}> <span dir="auto">${esc(o.label)}</span> <span class="muted">${o.n}</span></label>`).join("")}</div>
          <p class="md-filter-none muted"${opts.length ? " hidden" : ""}>${bi(T.fNone)}</p>
          ${n ? `<button type="button" class="link md-filter-clear">${bi(T.fClear)}</button>` : ""}</div></div>`;
    }).join("") + (active ? `<button type="button" class="btn btn-ghost btn-small md-clear-all">${bi(T.fClearAll)}</button>` : "");
  }
  // one set of listeners on the filters' box (its insides are redrawn as choices change)
  function filterEvents() {
    const box = root.querySelector(".md-filters");
    const closeAll = (except) => box.querySelectorAll(".md-filter").forEach((f) => {
      if (f === except) return;
      f.querySelector(".md-filter-panel").hidden = true;
      f.querySelector(".md-filter-btn").setAttribute("aria-expanded", "false");
    });
    box.addEventListener("click", (e) => {
      if (e.target.closest(".md-clear-all")) { FILTERS.forEach(([k]) => chosen[k].clear()); savedOnly = false; drawFilters(); drawDirectory(); return; }
      if (e.target.closest(".md-saved-toggle")) { savedOnly = !savedOnly; closeAll(); drawFilters(); drawDirectory(); return; }
      const f = e.target.closest(".md-filter");
      if (!f) return;
      if (e.target.closest(".md-filter-btn")) {
        const panel = f.querySelector(".md-filter-panel"), open = panel.hidden;
        closeAll(f);
        panel.hidden = !open;
        f.querySelector(".md-filter-btn").setAttribute("aria-expanded", String(open));
        if (open) { const s = panel.querySelector(".md-filter-search"); if (s) s.focus(); }
      } else if (e.target.closest(".md-filter-clear")) {
        chosen[f.dataset.k].clear(); drawFilters(); drawDirectory();
      }
    });
    box.addEventListener("change", (e) => {
      if (!e.target.matches(".md-filter-opt input")) return;
      const k = e.target.closest(".md-filter").dataset.k;
      if (e.target.checked) chosen[k].add(e.target.value); else chosen[k].delete(e.target.value);
      // redraw the buttons (their counts), keeping this panel open
      drawFilters();
      const again = box.querySelector(`.md-filter[data-k="${k}"]`);
      if (again) { again.querySelector(".md-filter-panel").hidden = false; again.querySelector(".md-filter-btn").setAttribute("aria-expanded", "true"); }
      drawDirectory();
    });
    box.addEventListener("input", (e) => {
      if (!e.target.matches(".md-filter-search")) return;
      const q = e.target.value.trim().toLowerCase(), panel = e.target.closest(".md-filter-panel");
      let shown = 0;
      panel.querySelectorAll(".md-filter-opt").forEach((o) => { const hit = !q || o.textContent.toLowerCase().includes(q); o.hidden = !hit; if (hit) shown++; });
      panel.querySelectorAll(".md-filter-group").forEach((g) => { g.hidden = !!q; });
      panel.querySelector(".md-filter-none").hidden = shown > 0;
    });
    document.addEventListener("click", (e) => { if (!e.target.closest(".md-filter")) closeAll(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeAll(); });
  }

  function drawDirectory() {
    if (!cache) return;
    const note = root.querySelector(".md-note");
    note.textContent = !me ? "" : !me.approved ? L(T.myPending) : me.visibility === "members" ? L(T.myMembers) : me.visibility !== "public" ? L(T.myHidden) : "";
    note.hidden = !note.textContent;

    const q = root.querySelector(".md-search").value.trim().toLowerCase();
    const list = cache.filter((p) => (!savedOnly || (saved && saved.has(p.id))) &&
      FILTERS.every(([k, , get]) => !chosen[k].size || get(p).some((v) => chosen[k].has(fKey(k, v)))) &&
      (!q || [p.name_ar, p.name_en, p.field, areaLabel(p.field_area), p.interests, p.hobbies, p.university, p.company, p.job_title, p.degree_ba, p.degree_ma, p.degree_phd, degreesText(p), placeOf(p)].join(" ").toLowerCase().includes(q)));
    root.querySelector(".md-count").textContent = countText(list.length);
    root.querySelector(".md-grid").innerHTML = list.length
      ? list.map((p) => `
        <div class="md-card-wrap">${heartBtn(p)}<button type="button" class="md-card-share md-share-btn" data-link="${esc(profileLink(p))}" data-title="${esc(p.name_en || p.name_ar)}" aria-label="${esc(L(T.share))}" title="${esc(L(T.share))}">${ic("share")}</button><button type="button" class="md-card" data-id="${p.id}">
          ${avatar(p, "md-photo")}
          <span class="md-card-text">
          <strong dir="auto">${esc(p.name_en || p.name_ar)}</strong>
          ${p.name_en && p.name_ar ? `<span class="md-alt">${esc(p.name_ar)}</span>` : ""}
          <span lang="en" dir="ltr">${esc(nowLine(p))}</span>
          ${p.field || p.field_area ? `<span class="md-field" dir="auto">${esc(p.field || (AREAS[p.field_area] || {}).en || "")}</span>` : ""}
          ${p.country ? `<span class="md-where" lang="en" dir="ltr">📍 ${esc(placeOf(p))}</span>` : ""}
          ${lookingOf(p).length ? `<span class="md-looking" lang="en" dir="ltr">🔎 Looking for: ${esc(lookingOf(p).map((k) => LOOKING[k].en).join(", "))}</span>` : ""}
          ${badgeHtml(p, true)}
          </span>
        </button></div>`).join("")
      : `<p class="muted">${esc(L(savedOnly ? T.noneSaved : cache.length ? T.none : T.empty))}</p>`;
  }

  // profile details in a dialog
  const dlg = document.createElement("dialog");
  dlg.className = "md-dialog";
  document.body.appendChild(dlg);
  dlg.addEventListener("click", (e) => { if (e.target === dlg || e.target.closest(".md-close")) dlg.close(); });
  // a profile as the directory shows it (the dialog, and the live preview on «ملفي»): in English, the Arabic name under
  // the English one (2026-12-12)
  function profileBody(p) {
    const interests = (p.interests || "").split(/[,،]/).map((s) => s.trim()).filter(Boolean);
    const btn = (cls, href, icon, label, extra) => `<a class="btn ${cls} btn-small" href="${esc(href)}"${extra || ' target="_blank" rel="noopener"'}>${icon ? ic(icon) : ""}${esc(label)}</a>`;
    return `
        ${avatar(p, "md-detail-photo")}
        <div class="md-en" lang="en" dir="ltr">
        <h2 dir="auto">${esc(p.name_en || p.name_ar)}</h2>
        ${p.name_en && p.name_ar ? `<p class="muted md-alt" lang="ar" dir="rtl">${esc(p.name_ar)}</p>` : ""}
        ${badgeHtml(p, true)}
        <p class="md-meta">${esc(nowLine(p))}</p>
        ${p.field || p.field_area ? `<p class="md-field" dir="auto">${esc([(AREAS[p.field_area] || {}).en, p.field].filter(Boolean).join(" · "))}</p>` : ""}
        ${p.country ? `<p class="md-where">📍 ${esc(placeOf(p))}</p>` : ""}
        ${lookingOf(p).length ? `<p class="md-looking-box">🔎 <strong>Looking for:</strong> ${esc(lookingOf(p).map((k) => LOOKING[k].en).join(", "))}</p>` : ""}
        ${p.bio ? `<p class="md-bio" dir="auto">${esc(p.bio)}</p>` : ""}
        ${interests.length ? `<ul class="chips md-chips">${interests.map((i) => `<li dir="auto">${esc(i)}</li>`).join("")}</ul>` : ""}
        ${String(p.hobbies || "").trim() ? `<p class="md-outside">🌿 <strong>Outside research:</strong> ${esc(String(p.hobbies).split(/[,،]/).map((s) => s.trim()).filter(Boolean).join(", "))}</p>` : ""}
        ${degreesHtml(p)}
        <div class="md-links">
          ${linkShown(p, "cv") ? btn("btn-primary", safeUrl(p.cv), "cv", T.cvBtn.en) : ""}
          ${/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.contact_email || "") ? btn("btn-ghost", `mailto:${p.contact_email}`, "email", T.btnEmail.en, ` title="${esc(p.contact_email)}"`) : ""}
          ${waNumber(p.phone) ? btn("btn-ghost", `https://wa.me/${waNumber(p.phone)}`, "whatsapp", T.btnWhatsApp.en) : ""}
          ${linkShown(p, "linkedin") ? btn("btn-ghost", safeUrl(p.linkedin), "linkedin", "LinkedIn") : ""}
          ${linkShown(p, "website") ? btn("btn-ghost", safeUrl(p.website), "globe", T.website.en) : ""}
          ${linkShown(p, "scholar") ? btn("btn-ghost", safeUrl(p.scholar), "", "Google Scholar") : ""}
        </div>
        ${p._card ? `<p class="md-updated md-card-note">${esc(T.cardNote.en)}</p>` : ""}
        ${p.updated_at && !p._card ? `<p class="md-updated">Last updated: ${esc(new Date(p.updated_at).toLocaleDateString("en-GB", { month: "long", year: "numeric" }))}</p>` : ""}
        </div>`;
  }
  function openProfile(p) {
    if (!p) return;
    dlg.innerHTML = `
      <button type="button" class="md-close" aria-label="×">×</button>
      <div class="md-detail">${profileBody(p)}
        <p class="md-share"><button type="button" class="btn btn-ghost btn-small md-share-btn" data-link="${esc(profileLink(p))}" data-title="${esc(p.name_en || p.name_ar)}">${ic("share")}${esc(T.share.en)}</button>${heartBtn(p, true)}</p>
      </div>`;
    dlg.showModal();
    // the address bar shows this profile's own link while it's open
    try { history.replaceState(null, "", `?p=${profileKey(p)}${preview ? "&preview=1" : ""}`); } catch (e) {}
  }
  dlg.addEventListener("close", () => { try { history.replaceState(null, "", preview ? "?preview=1" : location.pathname); } catch (e) {} });
  // «♥» on a card (and «Save» in the profile): not on your own profile, and only when signed in
  function heartBtn(p, withText) {
    if (!saved || (p._card && (!cardsSavable || !isCardId(p.id))) || (user && p.id === user.id)) return ""; // (not on an admin's preview)
    const on = saved.has(p.id);
    return `<button type="button" class="md-heart${withText ? " btn btn-ghost btn-small" : ""}${on ? " is-on" : ""}" data-id="${esc(p.id)}" aria-pressed="${on}" aria-label="${esc(L(on ? T.savedP : T.saveP))}">${on ? "♥" : "♡"}${withText ? ` ${esc((on ? T.savedP : T.saveP).en)}` : ""}</button>`;
  }
  document.addEventListener("click", async (e) => {
    const b = e.target.closest(".md-heart");
    if (!b || !saved) return;
    e.stopPropagation();
    const id = b.dataset.id, on = !saved.has(id);
    const paint = (state) => {
      if (state) saved.add(id); else saved.delete(id);
      document.querySelectorAll(`.md-heart[data-id="${id}"]`).forEach((h) => {
        h.classList.toggle("is-on", state); h.setAttribute("aria-pressed", String(state)); h.setAttribute("aria-label", L(state ? T.savedP : T.saveP));
        h.textContent = (state ? "♥" : "♡") + (h.classList.contains("btn") ? ` ${(state ? T.savedP : T.saveP).en}` : "");
      });
      const n = document.querySelector(".md-saved-toggle .md-filter-n"); if (n) n.textContent = saved.size;
    };
    paint(on);
    const { error } = isCardId(id)
      ? (on ? await sb.from("saved_cards").insert({ card_id: id }) : await sb.from("saved_cards").delete().eq("card_id", id))
      : (on ? await sb.from("saved_profiles").insert({ profile_id: id }) : await sb.from("saved_profiles").delete().eq("profile_id", id));
    if (error) paint(!on); // (not saved: back as it was)
    else if (savedOnly) drawDirectory();
  });

  // share a profile: the phone's share menu (WhatsApp, email…) where there is one, otherwise the link is copied
  // (also on «ملفي»)
  document.addEventListener("click", async (e) => {
    const b = e.target.closest(".md-copy, .md-share-btn");
    if (!b) return;
    const link = b.dataset.link;
    if (navigator.share) {
      try { await navigator.share({ title: `${b.dataset.title || ""} | SANAD`, url: link }); return; }
      catch (err) { if (err && err.name === "AbortError") return; } // (closed the menu: nothing else to do)
    }
    try { await navigator.clipboard.writeText(link); }
    catch (err) { const t = document.createElement("textarea"); t.value = link; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove(); }
    const old = b.innerHTML; if (b.classList.contains("md-card-share")) b.textContent = "✓"; else b.textContent = b.closest("dialog") ? T.copied.en : L(T.copied); setTimeout(() => { b.innerHTML = old; }, 1800);
  });

  // ======================================================================
  // Account: sign in with an email code, then create/edit the profile
  // ======================================================================
  let justJoined = false; // «ملفي» opened from the join form's thank-you screen, a moment after joining
  function drawSignIn(email) {
    enOnly = false; root.removeAttribute("dir"); root.removeAttribute("lang");
    root.innerHTML = `
      <div class="ma-card">
        ${joinNote(T.membersOnly)}
        <form class="ma-email" ${email ? "hidden" : ""}>
          <label class="jf-label" for="maEmail">${bi(T.email)}</label>
          <input id="maEmail" type="email" dir="ltr" autocomplete="email" required value="${esc(email || "")}">
          <button class="btn btn-primary" type="submit">${bi(T.sendCode)}</button>
          <p class="jf-error" aria-live="polite"></p>
        </form>
        <form class="ma-code" ${email ? "" : "hidden"}>
          <p>${bi(T.codeSent)} <strong dir="ltr">${esc(email || "")}</strong></p>
          <label class="jf-label" for="maCode">${bi(T.code)}</label>
          <input id="maCode" class="ma-code-input" inputmode="numeric" autocomplete="one-time-code" maxlength="10" dir="ltr" required>
          <button class="btn btn-primary" type="submit">${bi(T.verify)}</button>
          <p class="jf-error" aria-live="polite"></p>
          <p class="jf-hint">${bi(T.orLink)}</p>
          <p class="ma-alt"><button type="button" class="ma-link ma-resend">${bi(T.resend)}</button> · <button type="button" class="ma-link ma-other">${bi(T.otherEmail)}</button></p>
        </form>
      </div>`;
    const send = async (addr, errBox) => {
      // the email holds an 8-digit code (Supabase: Auth -> email OTP length; custom template) or, with Supabase's default template, a sign-in link back to this page
      const { error } = await sb.auth.signInWithOtp({ email: addr, options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname + location.search } });
      // an email with no SANAD join request: no account and no code (2026-12-signup-members-only.sql)
      // (just joined: the request reaches the database within a minute or so)
      if (error && /not_a_member/.test(error.message || "") && justJoined) {
        errBox.textContent = L({ ar: "ما زلنا نحفظ طلب انضمامكم، وقد يستغرق ذلك دقيقة. حاولوا مرة أخرى بعد قليل.", en: "We're still saving your join request; it can take a minute. Please try again shortly.", he: "אנחנו עדיין שומרים את בקשת ההצטרפות שלכם, וזה יכול לקחת דקה. נסו שוב בעוד רגע." });
        return false;
      }
      if (error && /not_a_member/.test(error.message || "")) {
        errBox.innerHTML = `${bi({ ar: "لم نجد طلب انضمام إلى سند بهذا البريد. «ملفي» لأعضاء مجتمع سند: املأوا استمارة الانضمام أولًا، أو ادخلوا بالبريد الذي سجّلتم به.",
          en: "We couldn't find a SANAD join request with this email. «My profile» is for SANAD members: fill in the join form first, or sign in with the email you joined with.",
          he: "לא מצאנו בקשת הצטרפות לסנד עם המייל הזה. «הפרופיל שלי» מיועד לחברי סנד: מלאו קודם את טופס ההצטרפות, או היכנסו עם המייל שאיתו נרשמתם." })} <a href="join">${bi(T.joinForm)}</a>`;
        return false;
      }
      if (error) { errBox.textContent = L(/rate|seconds/i.test(error.message) ? T.errRate : T.errGeneric); return false; }
      return true;
    };
    root.querySelector(".ma-email").addEventListener("submit", async (e) => {
      e.preventDefault();
      const addr = root.querySelector("#maEmail").value.trim();
      const err = e.target.querySelector(".jf-error");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr)) { err.textContent = L(T.errEmail); return; }
      e.target.querySelector("button").disabled = true;
      if (await send(addr, err)) drawSignIn(addr);
      else e.target.querySelector("button").disabled = false;
    });
    const codeForm = root.querySelector(".ma-code");
    codeForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const token = root.querySelector("#maCode").value.replace(/\D/g, "");
      const err = codeForm.querySelector(".jf-error");
      codeForm.querySelector("button[type=submit]").disabled = true;
      const { data, error } = await sb.auth.verifyOtp({ email, token, type: "email" });
      if (error) { err.textContent = L(T.errCode); codeForm.querySelector("button[type=submit]").disabled = false; return; }
      user = data.user;
      loadAccount();
    });
    codeForm.querySelector(".ma-resend").addEventListener("click", () => send(email, codeForm.querySelector(".jf-error")));
    codeForm.querySelector(".ma-other").addEventListener("click", () => drawSignIn(""));
    if (email) root.querySelector("#maCode").focus();
    // the email already filled in, one tap sends the code: from the welcome email's button (account#email=…; it leaves
    // the address bar at once) or from the join form's «تعديل ملفي» (this tab only). Not sent by itself: email scanners
    // open links, and each code is an email.
    let hinted = "";
    if (!email && /^#email=/.test(location.hash)) {
      try { hinted = decodeURIComponent(location.hash.slice(7)).trim(); } catch (e) {}
      try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
    }
    if (!email && !hinted) { try { hinted = sessionStorage.getItem("sanad-join-email") || ""; justJoined = !!hinted; } catch (e) {} }
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(hinted)) { root.querySelector("#maEmail").value = hinted; root.querySelector(".ma-email button").focus(); }
  }

  async function loadAccount() {
    // signed in from a meetup's registration form («الدخول» there): straight back to it, now filled in
    const back = new URLSearchParams(location.search).get("next") || "";
    if (user && /^meetup(\.html)?\?m=[\w-]+$/.test(back)) return location.replace(back);
    if (!user) return drawSignIn("");
    root.innerHTML = `<p class="muted">…</p>`;
    const [{ data: profile }, { data: admin }] = await Promise.all([
      sb.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      sb.rpc("is_admin"),
    ]);
    // «ملفي» is for SANAD's members only (2026-12-profiles-members-only.sql): someone without a profile whose email
    // isn't in a join request (nor an organiser or admin) is sent to the join form instead of an empty profile
    if (!profile && !admin) {
      const { data: may, error: mayErr } = await sb.rpc("can_have_profile").then((r) => r, () => ({ error: true }));
      if (!mayErr && may === false) {
        root.innerHTML = `<div class="ma-notmember">
          <p class="lead">${bi({ ar: `لم نجد طلب انضمام إلى سند بالبريد ${user.email}.`, en: `We couldn't find a SANAD join request with ${user.email}.`, he: `לא מצאנו בקשת הצטרפות לסנד עם ${user.email}.` })}</p>
          <p>${bi({ ar: "«ملفي» ودليل الأعضاء لأعضاء مجتمع سند. املأوا استمارة الانضمام أولًا، ثم عودوا إلى هنا بنفس البريد. سجّلتم ببريد آخر؟ ادخلوا به.",
                    en: "«My profile» and the members directory are for SANAD members. Fill in the join form first, then come back with the same email. Joined with another email? Sign in with it.",
                    he: "«הפרופיל שלי» ומדריך החברים מיועדים לחברי סנד. מלאו קודם את טופס ההצטרפות, ואז חזרו לכאן עם אותו מייל. נרשמתם עם מייל אחר? היכנסו איתו." })}</p>
          <div class="actions"><a class="btn btn-primary" href="join">${bi(T.joinForm)}</a>
            <button type="button" class="btn btn-ghost ma-signout">${bi(T.signOut)}</button></div></div>`;
        root.querySelector(".ma-signout").addEventListener("click", async () => { await sb.auth.signOut(); user = null; drawSignIn(""); });
        return;
      }
    }
    // links the member hides are kept apart in the database, readable only by them (2026-12-hidden-links-private.sql):
    // back into their form, so they stay there and return if shown again
    if (profile) { try { const { data: h } = await sb.rpc("my_hidden_links"); if (h) LINKS.forEach((k) => { if (h[k] && !profile[k]) profile[k] = h[k]; }); } catch (e) {} }
    // a new profile starts with what the person wrote in the join form; the email and phone from it (or the
    // sign-in email) wait in their boxes, unticked, until the person chooses to show them
    // a profile saved before (or without) the join answers can fill its EMPTY fields from them with one button
    let prefill = null, j = null, joinFill = null;
    try { ({ data: j } = await sb.rpc("my_join_contact")); } catch (e) {}
    contactSuggest = { contact_email: (j && j.email) || user.email || "", phone: (j && j.phone) || "" };
    if (j && j.answers) { try { (profile ? (joinFill = emptyOnly(profile, await fromJoinAnswers(j.answers))) : (prefill = await fromJoinAnswers(j.answers))); } catch (e) {} }
    drawProfileForm(profile, prefill, joinFill);
    if (admin) drawAdmin();
  }

  // the join answers a saved profile doesn't have yet (null if none): only empty fields, nothing it already has
  function emptyOnly(profile, fill) {
    const blank = (v) => v == null || v === "" || (Array.isArray(v) && !v.length);
    const out = {};
    Object.keys(fill).forEach((k) => { if (k !== "_fromJoin" && blank(profile[k])) out[k] = fill[k]; });
    // the name goes as one: not over an older profile's full name
    if (profile.name_ar || profile.first_ar) ["first_ar", "last_ar", "name_ar"].forEach((k) => delete out[k]);
    if (profile.name_en || profile.first_en) ["first_en", "last_en", "name_en"].forEach((k) => delete out[k]);
    if (!out.field_area) delete out.field; // the specialization only with its field, if both are empty
    return Object.keys(out).length ? out : null;
  }

  // The join form's answers (stored by their question titles) -> profile fields. The titles come from the form's
  // own description (data/forms/join-new.json), so renaming a question there keeps this working.
  async function fromJoinAnswers(answers) {
    const get = (u) => fetch(BASE + u).then((r) => r.json());
    // fetched once (the join page's preview calls this on every answer)
    fromJoinAnswers.refs = fromJoinAnswers.refs || Promise.all([get("data/forms/join-new.json"), get("data/fields.json"), get("data/specializations.json")]);
    const [form, fields, specs] = await fromJoinAnswers.refs;
    const titles = Object.fromEntries(form.groups.flatMap((g) => g.fields).map((f) => [f.id, f.label]));
    const a = (id) => String(answers[titles[id]] || "").trim();
    const out = { first_ar: a("first_ar"), last_ar: a("last_ar"), first_en: a("first_en"), last_en: a("last_en"), _fromJoin: true };
    out.name_ar = [out.first_ar, out.last_ar].filter(Boolean).join(" ");
    out.name_en = [out.first_en, out.last_en].filter(Boolean).join(" ");
    const inst = uniName(a("institution"));
    out.university = UNIVERSITIES.includes(inst) ? inst : a("institution_name") || inst;
    const status = a("status"), degree = a("degree"), position = a("position");
    out.stage = /طالب/.test(status) ? { "بكالوريوس": "bachelor", "ماجستير": "master", "دكتوراه": "phd" }[degree] || ""
      : /باحث/.test(status) ? (/ما بعد الدكتوراه/.test(position) ? "postdoc" : /هيئة تدريسية/.test(position) ? "faculty" : "other")
      : /خارج الأكاديميا/.test(status) ? "industry" : "";
    // the specialization: asked of MA and PhD students and of everyone who isn't a student (not of a BA student)
    const subj = a("specialization") || a("specialization_study"), spec = specs.find((x) => x.ar === subj);
    const area = fields.find((x) => x.ar === a("field")) || (spec && fields.find((x) => x.key === spec.area));
    out.field_area = area ? area.key : "";
    out.field = spec ? spec.en : subj;
    out.linkedin = a("linkedin"); out.website = a("website"); out.scholar = a("scholar");
    if (a("country") && !hasLetters(a("country") + a("city"))) { out.country = a("country"); out.city = a("city"); }
    if (out.stage === "industry") { if (!hasLetters(a("company"))) out.company = a("company"); if (!hasLetters(a("job_title"))) out.job_title = a("job_title"); }
    // the degree they are studying now
    const level = /طالب/.test(status) ? { "بكالوريوس": "ba", "ماجستير": "ma", "دكتوراه": "phd" }[degree] : out.stage === "postdoc" ? "postdoc" : "";
    if (level) out.degrees = [{ level, institution: uniEn(out.university), field: area ? area.en : "", spec: out.field, to: "now" }];
    Object.keys(out).forEach((k) => { if (out[k] === "") delete out[k]; });
    return out;
  }

  // shrink + square-crop the chosen photo in the browser before upload
  function squareJpeg(file, size = 480) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const s = Math.min(img.width, img.height);
        const c = document.createElement("canvas");
        c.width = c.height = size;
        c.getContext("2d").drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
        c.toBlob((b) => (b ? resolve(b) : reject(new Error("photo"))), "image/jpeg", 0.85);
        URL.revokeObjectURL(img.src);
      };
      img.onerror = reject;
      img.src = URL.createObjectURL(file);
    });
  }

  // Research interests as keyword chips (up to 5, in English), suggesting the words other members already use
  // (public.interest_keywords: words only) and a starting list, so people pick the same ones, like on Google Scholar
  let knownWords = null;
  const loadWords = () => knownWords || (knownWords = Promise.all([
    sb.rpc("interest_keywords").then(({ data }) => (data || []).map((r) => r.keyword)).catch(() => []),
    fetch("data/interests-seed.json").then((r) => r.json()).catch(() => []),
  ]).then(([used, seed]) => { const seen = new Set(); return [...used, ...seed].filter((w) => w && !seen.has(w.toLowerCase()) && seen.add(w.toLowerCase())); }));
  // hobbies to suggest for «Outside research» (anything else can be typed)
  const HOBBIES = ["Hiking", "Running", "Swimming", "Cycling", "Football", "Basketball", "Yoga", "Gym", "Cooking", "Baking", "Reading", "Writing",
    "Poetry", "Music", "Oud", "Piano", "Guitar", "Singing", "Dabke", "Dancing", "Photography", "Painting", "Drawing", "Theater", "Film", "Travel",
    "Camping", "Gardening", "Volunteering", "Chess", "Board games", "Video games", "Podcasts", "Languages", "Coffee", "Nature", "Birdwatching"];
  function keywordBox(wrap, out, opts) {
    const load = (opts && opts.load) || loadWords, ph = (opts && opts.placeholder) || T.kwPlaceholder;
    const box = wrap.closest(".jf-field"), inp = wrap.querySelector("input"), chips = wrap.querySelector(".jf-kw-chips"), list = wrap.querySelector(".jf-pick-list");
    const max = 5;
    let words = (out.value || "").split(/[,،]/).map((s) => s.trim()).filter(Boolean).slice(0, max), known = [], items = [], active = -1;
    load().then((k) => { known = k; words = words.map((w) => known.find((x) => x.toLowerCase() === w.toLowerCase()) || w); draw(); });
    const draw = () => {
      chips.innerHTML = words.map((w, n) => `<span class="jf-kw-chip" dir="auto">${esc(w)}<button type="button" data-n="${n}" aria-label="${esc(L(T.kwRemove))} ${esc(w)}">×</button></span>`).join("");
      out.value = words.join(", ");
      inp.placeholder = words.length >= max ? L(T.kwMax) : L(ph);
      inp.disabled = words.length >= max;
      out.dispatchEvent(new Event("input", { bubbles: true })); // (the live preview)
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
        .sort((a, b) => b.toLowerCase().startsWith(q) - a.toLowerCase().startsWith(q)).slice(0, 8);
      items = hits.some((w) => w.toLowerCase() === q) ? hits : [...hits, null]; // null = «add what I typed»
      list.innerHTML = items.map((w, n) => `<li role="option" id="${inp.id}o${n}" dir="auto"${w ? "" : ' class="jf-pick-otheropt"'}>${esc(w || L(T.kwNew).replace("%s", inp.value.trim()))}</li>`).join("");
      list.hidden = false; inp.setAttribute("aria-expanded", "true"); mark(0);
    };
    const add = (w) => {
      w = (w || inp.value).replace(/,/g, " ").replace(/\s+/g, " ").trim().slice(0, 55); // (5 × 55 fits the 300 characters)
      if (!w) return;
      if (hasLetters(w)) { box.classList.add("has-error"); box.querySelector(".jf-error").textContent = L(T.errEnglish); return; }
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
    wrap.addEventListener("click", (e) => { if (e.target.classList.contains("jf-kw")) inp.focus(); });
    draw();
  }

  function drawProfileForm(p, prefill, joinFill) {
    enOnly = true; root.setAttribute("dir", "ltr"); root.setAttribute("lang", "en");
    const isNew = !p;
    p = p || { visibility: "public", ...(prefill || {}) }; // a new profile starts as «everyone» (the member can choose «members only»)
    p = { ...p, university: uniName(p.university) };
    const uniKnown = !p.university || UNIVERSITIES.includes(p.university);
    // which choice the list shows: abroad (a country is saved), a listed one, or «Other» with a typed name
    const uniPick = p.country ? ABROAD : uniKnown ? p.university : OTHER, uniTyped = uniPick === ABROAD || uniPick === OTHER ? (p.university === ABROAD ? "" : p.university || "") : "";
    // first and last name: stored apart; an older profile has only the full name,
    // split at its first space until the member fixes it
    const split = (full) => { const s = String(full || "").trim(), i = s.indexOf(" "); return i < 0 ? [s, ""] : [s.slice(0, i), s.slice(i + 1)]; };
    const [fa, la] = p.first_ar != null ? [p.first_ar, p.last_ar || ""] : split(p.name_ar);
    const [fe, le] = p.first_en != null ? [p.first_en, p.last_en || ""] : split(p.name_en);
    // a year box: this year + 6 down to 1975 (the «to» box also has «Present»)
    const thisYear = new Date().getFullYear();
    const yearSel = (name, val, withNow) => `<select name="${name}" dir="ltr" data-req><option value="">—</option>${withNow ? `<option value="now" ${val === "now" ? "selected" : ""}>${esc(L(T.yearNow))}</option>` : ""}${
      Array.from({ length: thisYear + 7 - 1975 }, (_, i) => String(thisYear + 6 - i)).map((y) => `<option ${y === String(val) ? "selected" : ""}>${y}</option>`).join("")}</select>`;
    // the degrees and research experience as typed (filled rows only)
    const collect = (form) => {
      const v = (n) => ((form[n] && form[n].value) || "").trim();
      const pick = (prefix, keys) => Object.fromEntries(keys.map((k) => [k, v(`${prefix}_${k}`)]).filter(([, x]) => x));
      const filled = (o) => Object.keys(o).some((k) => o[k] !== undefined && !["level", "supervisor_title", "sup2_title", "sector", "direct", "md", "mdphd", "nothesis", "from_m", "to_m", "country"].includes(k));
      // a month only goes with its year (and none with «Present»)
      const months = (o) => { if (!o.from) delete o.from_m; if (!o.to || o.to === "now") delete o.to_m; return o; };
      // the supervisor: first and last name apart, and together (what the profile shows)
      const supName = (o) => {
        const n = [o.sup_first, o.sup_last].filter(Boolean).join(" "), n2 = [o.sup2_first, o.sup2_last].filter(Boolean).join(" ");
        if (n) o.supervisor = n;
        if (n2) o.supervisor2 = n2; else delete o.sup2_title;
        return o;
      };
      // the degree's ticks: medicine, MD-PhD, direct track; a second field only with «Double major»
      const ticks = (prefix) => {
        const on = (k) => form[`${prefix}_${k}`] && form[`${prefix}_${k}`].checked, o = {};
        ["md", "mdphd", "direct", "nothesis"].forEach((k) => { if (on(k)) o[k] = true; });
        if (on("nothesis")) Object.assign(o, { supervisor_title: undefined, sup_first: undefined, sup_last: undefined, sup2_title: undefined, sup2_first: undefined, sup2_last: undefined, research: undefined });
        if (form[`${prefix}_double`] && !on("double")) o.field2 = undefined;
        return o;
      };
      const degrees = ALL_LEVELS.flatMap(([lv]) => [0, 1].map((n) => ({ level: lv, ...pick(`deg_${lv}_${n}`, ["institution", "country", "field", "field2", "spec", "supervisor_title", "sup_first", "sup_last", "sup2_title", "sup2_first", "sup2_last", "from", "from_m", "to", "to_m", "research"]), ...ticks(`deg_${lv}_${n}`) }))).map(months).map(supName).filter(filled);
      const experience = [0, 1, 2, 3, 4].map((n) => ({ ...pick(`exp_${n}`, ["role", "org", "sector", "from", "from_m", "to", "to_m", "summary"]), ...(form[`exp_${n}_abroad`] && form[`exp_${n}_abroad`].checked && v(`exp_${n}_country`) ? { country: v(`exp_${n}_country`) } : {}) })).map(months).filter(filled);
      return { degrees, experience };
    };
    // a month (optional) next to each year
    const monthSel = (name, val) => `<select name="${name}" class="ma-month" aria-label="${esc(L(T.month))}"><option value="">${esc(L(T.month))}</option>${MONTHS.map((m, i) => `<option value="${String(i + 1).padStart(2, "0")}" ${String(val) === String(i + 1).padStart(2, "0") ? "selected" : ""}>${m}</option>`).join("")}</select>`;
    const yearsBoxes = (prefix, x) => { const [f, t] = yearsOf(x); return `<label><span>${bi(T.yearFrom)} <span class="jf-req">*</span></span><span class="ma-when">${monthSel(`${prefix}_from_m`, x.from_m)}${yearSel(`${prefix}_from`, f)}</span></label><label><span>${bi(T.yearTo)} <span class="jf-req">*</span></span><span class="ma-when">${monthSel(`${prefix}_to_m`, x.to_m)}${yearSel(`${prefix}_to`, t, true)}</span></label><span class="ma-years-hint">${bi(T.monthOpt)}</span>`; };
    // the Arabic name boxes: label and box right to left, in Arabic
    const arField = (html) => html.replace('<div class="jf-field', '<div dir="rtl" lang="ar" class="ma-ar-name jf-field');
    const field = (id, label, input, opt) => `<div class="jf-field${opt && opt.wide ? " jf-wide" : ""}"><label class="jf-label" for="${id}">${bi(label)}${opt && opt.required ? ' <span class="jf-req">*</span>' : ` <span class="jf-opt">(${bi(T.optional)})</span>`}</label>${input}<p class="jf-error"></p></div>`;
    root.innerHTML = `
      <div class="ma-bar">
        <span class="muted">${bi(T.signedInAs)} <strong dir="ltr">${esc(user.email)}</strong></span>
        <span class="ma-bar-actions"><a class="btn btn-ghost btn-small" href="members${preview ? "?preview=1" : ""}">${bi(T.viewDir)}</a><button type="button" class="btn btn-ghost btn-small ma-signout">${bi(T.signOut)}</button></span>
      </div>
      ${isNew ? "" : `<p class="ma-status ${p.approved ? "is-ok" : ""}">${bi(p.approved ? T.statusApproved : T.statusPending)}</p>`}
      ${!isNew && p.approved && p.visibility !== "hidden" ? `<p class="ma-mylink">${bi(T.myLink)} <a href="${esc(profileLink(p))}" dir="ltr">${esc(profileLink(p).replace(/^https?:\/\//, ""))}</a> <button type="button" class="btn btn-ghost btn-small md-share-btn" data-link="${esc(profileLink(p))}" data-title="${esc(p.name_en || p.name_ar)}">${ic("share")}${bi(T.share)}</button></p>` : ""}
      <form class="jf ma-profile" novalidate>
        <div class="ma-progress" aria-live="polite"></div>
        <section class="jf-group">
          <h2><span class="jf-step">1</span>${bi(T.secAbout)}</h2>
          ${prefill && prefill._fromJoin ? `<p class="ma-prefilled">${bi(T.fromJoin)}</p>` : ""}
          ${joinFill ? `<p class="ma-prefilled">${bi(T.joinFillHint)} <button type="button" class="btn btn-ghost btn-small ma-joinfill">${bi(T.joinFill)}</button></p>` : ""}
          <p class="ma-en-note">🇬🇧 ${bi(T.enNote)}</p>
          <div class="ma-photo-row">
            ${avatar({ ...p, name_ar: p.name_ar || "؟" }, "ma-photo")}
            <div><label class="btn btn-ghost btn-small ma-photo-btn">${bi(T.choosePhoto)}<input type="file" accept="image/*" hidden></label><p class="jf-hint">${bi(T.photoHint)}</p></div>
          </div>
          <div class="jf-grid">
            ${arField(field("pFirstAr", { ...T.firstAr, en: T.firstAr.ar }, `<input id="pFirstAr" name="first_ar" required maxlength="40" dir="rtl" lang="ar" data-script="ar" value="${esc(fa)}">`, { required: true }))}
            ${arField(field("pLastAr", { ...T.lastAr, en: T.lastAr.ar }, `<input id="pLastAr" name="last_ar" required maxlength="40" dir="rtl" lang="ar" data-script="ar" value="${esc(la)}">`, { required: true }))}
            ${field("pFirstEn", T.firstEn, `<input id="pFirstEn" name="first_en" required maxlength="40" dir="ltr" data-script="en" value="${esc(fe)}">`, { required: true })}
            ${field("pLastEn", T.lastEn, `<input id="pLastEn" name="last_en" required maxlength="40" dir="ltr" data-script="en" value="${esc(le)}">`, { required: true })}
          </div>
        </section>
        <section class="jf-group">
          <h2><span class="jf-step">2</span>${bi(T.secStudy)}</h2>
          <div class="jf-grid">
            ${field("pStage", T.stage, `<select id="pStage" name="stage" required><option value=""></option>${Object.keys(STAGES).map((k) => `<option value="${k}" ${p.stage === k ? "selected" : ""}>${esc(L(STAGES[k]))}</option>`).join("")}</select>`, { required: true })}
            ${field("pUni", T.university, `<select id="pUni" name="uni_select" required><option value=""></option>${UNIVERSITIES.map((u) => `<option value="${esc(u)}" ${uniPick === u ? "selected" : ""}>${esc(u === ABROAD ? "Institution abroad" : uniEn(u))}</option>`).join("")}<option value="${OTHER}" ${uniPick === OTHER ? "selected" : ""}>Other</option></select>`, { required: true })}
            ${field("pUniOther", T.uniOther, `<input id="pUniOther" name="uni_other" maxlength="120" dir="ltr" data-english value="${esc(uniTyped)}">`, { required: true })}
            ${field("pCountry", T.country, `<input id="pCountry" name="country" maxlength="60" dir="ltr" data-english placeholder="Germany" value="${esc(p.country)}">`, { required: true })}
            ${field("pCity", T.city, `<input id="pCity" name="city" maxlength="60" dir="ltr" data-english placeholder="Berlin" value="${esc(p.city)}">`, { required: true })}
            ${field("pCompany", T.company, `<input id="pCompany" name="company" maxlength="120" dir="ltr" data-english placeholder="e.g. Intel" value="${esc(p.company)}">`, { required: true })}
            ${field("pJobTitle", T.jobTitle, `<input id="pJobTitle" name="job_title" maxlength="120" dir="ltr" data-english placeholder="e.g. Data Scientist" value="${esc(p.job_title)}">`)}
            ${field("pArea", T.fieldArea, `<div class="jf-pick ma-area"><input id="pArea" class="jf-pick-input" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="pAreaList" autocomplete="off" placeholder="${esc(L(T.areaSearch))}" value="${esc(p.field_area in AREAS ? L(AREAS[p.field_area]) : "")}"><ul class="jf-pick-list" id="pAreaList" role="listbox" hidden></ul></div><input type="hidden" name="field_area" value="${esc(p.field_area in AREAS ? p.field_area : "")}" required>`, { required: true })}
            ${field("pField", T.field, `<div class="jf-pick ma-spec"><input id="pField" name="field" class="jf-pick-input" type="text" required maxlength="120" dir="ltr" data-english placeholder="${esc(L(T.specSearch))}" value="${esc(p.field)}"><ul class="jf-pick-list" hidden></ul></div><span class="jf-hint">${bi(T.fieldHint)}</span>`, { required: true })}
            ${field("pInterests", T.interests, `<span class="jf-hint">${bi(T.kwHint)}</span><div class="jf-kw-wrap"><div class="jf-kw"><span class="jf-kw-chips"></span><input id="pInterests" class="jf-kw-input" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="pInterestsList" autocomplete="off" dir="auto" placeholder="${esc(L(T.kwPlaceholder))}"></div>
              <ul class="jf-pick-list" id="pInterestsList" role="listbox" hidden></ul></div><input type="hidden" name="interests" value="${esc(p.interests)}">`, { wide: true })}
            ${field("pBio", T.bio, `<textarea id="pBio" name="bio" rows="3" maxlength="600" dir="ltr" data-english placeholder="${esc(L(T.bioPh))}">${esc(p.bio)}</textarea><span class="jf-hint ma-count" dir="ltr">0 / 600</span>`, { wide: true })}
            ${field("pOutside", T.outside, `<span class="jf-hint">${bi(T.outsideHint)}</span><div class="jf-kw-wrap ma-outside"><div class="jf-kw"><span class="jf-kw-chips"></span><input id="pOutside" class="jf-kw-input" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="pOutsideList" autocomplete="off" dir="auto" placeholder="${esc(L(T.outsidePh))}"></div>
              <ul class="jf-pick-list" id="pOutsideList" role="listbox" hidden></ul></div><input type="hidden" name="hobbies" value="${esc(p.hobbies)}">`, { wide: true })}
          </div>
        </section>
        <section class="jf-group">
          <h2><span class="jf-step">3</span>🎓 ${bi(T.degrees)}</h2>
          <div class="jf-grid">
            <fieldset class="jf-field jf-wide ma-degrees"><span class="jf-hint">${bi(T.degreesHint)}</span>
              
              ${ALL_LEVELS.map(([lv, t]) => {
                // up to 2 of each kind of degree (e.g. two postdocs); the second shows when filled in or asked for
                const mine = arr(p.degrees).filter((x) => x.level === lv);
                // (an older profile has only one line, degree_ba / degree_ma / degree_phd: it starts the first box)
                if (!mine.length && p[`degree_${lv}`]) { const [i, f] = enUni(p[`degree_${lv}`]).split(/,\s*/); mine.push({ institution: i || "", field: f || "" }); }
                // open when filled in, or when the stage says they have (or are doing) this degree
                const fits = { ba: ["bachelor", "md", "master", "phd", "postdoc", "faculty", "industry"], ma: ["master", "phd", "postdoc", "faculty"], phd: ["phd", "postdoc", "faculty"], postdoc: ["postdoc", "faculty"] }[lv].includes(p.stage);
                return [0, 1].map((n) => {
                  const d = mine[n] || {}, name = `deg_${lv}_${n}`, research = lv !== "ba";
                  const inp = (k, label, attrs) => `<label><span>${bi(label)}${/data-req/.test(attrs) ? ' <span class="jf-req">*</span>' : ""}</span><input name="${name}_${k}" ${attrs} data-english value="${esc(k === "institution" ? enUni(d[k]) : d[k] || "")}"></label>`;
                  const has = Object.values(d).some(Boolean);
                  return `<details class="ma-deg" data-level="${lv}"${n && !has ? " hidden" : ""}${has || (!n && fits) ? " open" : ""}><summary><h4>${bi(lv === "ba" && d.md ? T.degreeMd : T[t])}${n ? " 2" : ""}</h4><span class="ma-deg-add">${bi(T.addLevel)}</span></summary><div class="ma-deg-grid">
                  ${lv === "ba" ? `<label class="ma-showlink ma-deg-wide"><input type="checkbox" name="${name}_md" ${d.md ? "checked" : ""}> ${bi(T.degMd)}</label>` : ""}
                  ${inp("institution", T.degInstitution, `data-req maxlength="120" dir="ltr" placeholder="Pick or type, e.g. University of Haifa"`)}
                  ${inp("field", T.degField, `data-req maxlength="120" dir="ltr" placeholder="Pick or type, e.g. Chemistry"`)}
                  <label class="ma-deg-country"${d.country ? "" : " hidden"}><span>${bi(T.country)} <span class="jf-req">*</span></span><input name="${name}_country" data-req maxlength="60" dir="ltr" data-english placeholder="e.g. United Kingdom" value="${esc(d.country || "")}"></label>
                  ${lv === "ba" ? `<label class="ma-showlink ma-deg-wide"><input type="checkbox" name="${name}_double" ${d.field2 ? "checked" : ""}> ${bi(T.degDouble)}</label>
                  <label class="ma-field2"${d.field2 ? "" : " hidden"}><span>${bi(T.degField2)}</span><input name="${name}_field2" maxlength="120" dir="ltr" data-english placeholder="Pick or type, e.g. Psychology" value="${esc(d.field2 || "")}"></label>` : ""}
                  ${inp("spec", T.degSpec, `maxlength="120" dir="ltr" placeholder="Pick or type, e.g. Organic chemistry"`)}
                  ${research ? (() => { const [st, sn] = supOf(d), [sf, sl] = d.sup_first != null ? [d.sup_first, d.sup_last || ""] : splitName(sn); return `<label class="ma-sup ma-deg-wide"${d.nothesis ? " hidden" : ""}><span>${bi(lv === "postdoc" ? T.degHost : T.degSupervisor)} <span class="jf-opt">(${bi(T.optional)})</span></span><span class="ma-sup-row">
                    <select name="${name}_supervisor_title" aria-label="${esc(L(T.supTitle))}" dir="ltr">${["", "Dr.", "Prof."].map((x) => `<option value="${x}" ${x === st ? "selected" : ""}>${x || "—"}</option>`).join("")}</select>
                    <input name="${name}_sup_first" maxlength="50" dir="ltr" data-english placeholder="First name" aria-label="First name" value="${esc(sf)}">
                    <input name="${name}_sup_last" maxlength="50" dir="ltr" data-english placeholder="Last name" aria-label="Last name" value="${esc(sl)}"></span></label>
                  <label class="ma-sup ma-deg-wide ma-sup2"${d.supervisor2 ? "" : " hidden"}><span>${bi(lv === "postdoc" ? T.degHost2 : T.degSup2)}</span><span class="ma-sup-row">
                    <select name="${name}_sup2_title" aria-label="${esc(L(T.supTitle))}" dir="ltr">${["", "Dr.", "Prof."].map((x) => `<option value="${x}" ${x === (d.sup2_title || "") ? "selected" : ""}>${x || "—"}</option>`).join("")}</select>
                    <input name="${name}_sup2_first" maxlength="50" dir="ltr" data-english placeholder="First name" aria-label="First name" value="${esc(d.sup2_first || "")}">
                    <input name="${name}_sup2_last" maxlength="50" dir="ltr" data-english placeholder="Last name" aria-label="Last name" value="${esc(d.sup2_last || "")}"></span></label>
                  <p class="ma-deg-wide ma-sup2-add"${d.supervisor2 || d.nothesis ? " hidden" : ""}><button type="button" class="link" data-sup2>${bi(lv === "postdoc" ? T.degCoHost : T.degCoSup)}</button></p>` })() : ""}
                  <span class="ma-years">${yearsBoxes(name, d)}</span>
                  ${lv === "phd" ? `<label class="ma-showlink ma-deg-wide"><input type="checkbox" name="${name}_direct" ${d.direct ? "checked" : ""}> ${bi(T.degDirect)}</label>
                  <label class="ma-showlink ma-deg-wide"><input type="checkbox" name="${name}_mdphd" ${d.mdphd ? "checked" : ""}> ${bi(T.degMdPhd)}</label>` : ""}
                  ${lv === "ma" ? `<label class="ma-showlink ma-deg-wide"><input type="checkbox" name="${name}_nothesis" ${d.nothesis ? "checked" : ""}> ${bi(T.degNoThesis)}</label>` : ""}
                  ${research ? `<label class="ma-deg-wide ma-research"${d.nothesis ? " hidden" : ""}><span>${bi(T.degResearch)}</span><input name="${name}_research" maxlength="200" dir="ltr" data-english value="${esc(d.research || "")}"></label>` : ""}
                </div>${n ? "" : `<p class="ma-deg-more"${mine.length > 1 ? " hidden" : ""}><button type="button" class="link" data-more="${lv}">${bi(T.addAnother)}</button></p>`}<p class="jf-error"></p></details>`;
                }).join("");
              }).join("")}
            </fieldset>
          </div>
        </section>
        <section class="jf-group">
          <h2><span class="jf-step">4</span>🔬 ${bi(T.expTitle)}</h2>
          <div class="jf-grid">
            <fieldset class="jf-field jf-wide ma-degrees ma-exp"><span class="jf-hint">${bi(T.expHint)}</span>
              ${[0, 1, 2, 3, 4].map((n) => {
                const x = arr(p.experience)[n] || {}, shown = n === 0 || arr(p.experience).length > n;
                const inp = (k, label, attrs) => `<label><span>${bi(label)}${/data-req/.test(attrs) ? ' <span class="jf-req">*</span>' : ""}</span><input name="exp_${n}_${k}" ${attrs} data-english value="${esc(x[k] || "")}"></label>`;
                return `<div class="ma-deg"${shown ? "" : " hidden"}><div class="ma-deg-grid">
                  <label class="ma-deg-wide ma-sector"><span>${bi(T.expSector)} <span class="jf-req">*</span></span><select name="exp_${n}_sector" data-req><option value=""></option>${Object.keys(SECTORS).map((k) => `<option value="${k}" ${x.sector === k ? "selected" : ""}>${esc(L(SECTORS[k]))}</option>`).join("")}</select></label>
                  ${inp("role", T.expRole, 'data-req maxlength="80" dir="ltr" placeholder="Research Assistant"')}
                  ${inp("org", T.expOrg, 'data-req maxlength="100" dir="ltr" placeholder="Google Research"')}
                  <label class="ma-showlink ma-exp-abroad"><input type="checkbox" name="exp_${n}_abroad" ${x.country ? "checked" : ""}> ${bi(T.expAbroad)}</label>
                  <label class="ma-exp-country"${x.country ? "" : " hidden"}><span>${bi(T.country)} <span class="jf-req">*</span></span><input name="exp_${n}_country" maxlength="60" dir="ltr" data-english placeholder="e.g. Germany" value="${esc(x.country || "")}"></label>
                  <span class="ma-years">${yearsBoxes(`exp_${n}`, x)}</span>
                  <label class="ma-deg-wide"><span>${bi(T.expSummary)}</span><input name="exp_${n}_summary" maxlength="160" dir="ltr" data-english value="${esc(x.summary || "")}"></label>
                </div><p class="jf-error"></p></div>`;
              }).join("")}
              ${arr(p.experience).length < 5 ? `<p><button type="button" class="link ma-exp-add">${bi(T.expAdd)}</button></p>` : ""}
            </fieldset>
          </div>
        </section>
        <section class="jf-group">
          <h2><span class="jf-step">5</span>🔎 ${bi(T.secLooking)}</h2>
          <p class="jf-hint">${bi(T.lookingHint)}</p>
          <div class="jf-choices ma-looking">${Object.keys(LOOKING).map((k) => `<label class="jf-choice"><input type="checkbox" name="look_${k}" ${lookingOf(p).includes(k) ? "checked" : ""}><span>${bi(LOOKING[k])}</span></label>`).join("")}</div>
        </section>
        <section class="jf-group">
          <h2><span class="jf-step">5</span>${bi(T.secLinks)}</h2>
          <p class="jf-hint">${bi(T.linksHint)}</p>
          <div class="jf-grid">
            ${field("pScholar", T.scholar, `<input id="pScholar" name="scholar" dir="ltr" maxlength="300" placeholder="scholar.google.com/citations?user=…" value="${esc(p.scholar)}"><label class="ma-showlink"><input type="checkbox" name="show_scholar" ${arr(p.hidden_links).includes("scholar") ? "" : "checked"}> ${bi(T.showLink)}</label>`)}
            ${field("pWebsite", T.website, `<input id="pWebsite" name="website" dir="ltr" maxlength="300" placeholder="https://…" value="${esc(p.website)}"><label class="ma-showlink"><input type="checkbox" name="show_website" ${arr(p.hidden_links).includes("website") ? "" : "checked"}> ${bi(T.showLink)}</label>`)}
            ${field("pCv", T.cv, `<input id="pCv" name="cv" dir="ltr" maxlength="300" placeholder="https://drive.google.com/…" value="${esc(p.cv)}"><label class="ma-showlink"><input type="checkbox" name="show_cv" ${arr(p.hidden_links).includes("cv") ? "" : "checked"}> ${bi(T.showLink)}</label><span class="jf-hint">${bi(T.cvHint)}</span>`)}
          </div>
        </section>
        <section class="jf-group">
          <h2><span class="jf-step">6</span>${bi(T.contactTitle)}</h2>
          <div class="jf-grid">
            <fieldset class="jf-field jf-wide ma-contact"><span class="jf-hint ma-contact-hint">${bi(T.contactHint)}</span><span class="jf-hint ma-contact-hint">${bi(T.contactHint2)}</span>
              <div class="jf-grid">
                ${field("pContact", T.contactEmail, `<input id="pContact" name="contact_email" type="email" dir="ltr" maxlength="200" placeholder="name@example.com" value="${esc(p.contact_email || contactSuggest.contact_email || "")}">${contactBox(p, "contact_email")}`).replace(/ <span class="jf-opt">\(.*?\)<\/span>/, "")}
                ${field("pPhone", T.phone, `<input id="pPhone" name="phone" type="tel" inputmode="tel" dir="ltr" maxlength="40" placeholder="050-123 4567" value="${esc(p.phone || contactSuggest.phone || "")}">${contactBox(p, "phone")}`).replace(/ <span class="jf-opt">\(.*?\)<\/span>/, "")}
                ${field("pLinkedin", T.linkedin, `<input id="pLinkedin" name="linkedin" dir="ltr" maxlength="300" placeholder="linkedin.com/in/…" value="${esc(p.linkedin)}"><label class="ma-showlink"><input type="checkbox" name="show_linkedin" ${arr(p.hidden_links).includes("linkedin") ? "" : "checked"}> ${bi(T.showLink)}</label>`).replace(/ <span class="jf-opt">\(.*?\)<\/span>/, "")}
              </div>
              <p class="jf-error ma-contact-error" aria-live="polite"></p>
            </fieldset>
          </div>
        </section>
        <section class="jf-group">
          <h2><span class="jf-step">7</span>${bi(T.secShow)}</h2>
          <div class="jf-grid">
            <fieldset class="jf-field jf-wide ma-vis"><legend class="jf-label">${bi(T.visibility)} <span class="jf-req">*</span></legend><span class="jf-hint">${bi(T.visHint)}</span>
              <!-- (a «members only» profile chooses again on each visit, to invite it to open up; «everyone» stays chosen) -->
              <div class="jf-choices">
                <label class="jf-choice"><input type="radio" name="visibility" value="public" ${p.visibility === "public" ? "checked" : ""}><span>${bi(T.visPublic)}</span></label>
                <label class="jf-choice"><input type="radio" name="visibility" value="members"><span>${bi(T.visMembers)}</span></label>
                ${p.visibility === "hidden" ? `<label class="jf-choice"><input type="radio" name="visibility" value="hidden" checked><span>${bi(T.visHidden)}</span></label>` : ""}
              </div><p class="jf-error" aria-live="polite"></p></fieldset>
            <label class="ma-consent jf-wide"><input type="checkbox" name="consent" ${isNew ? "" : "checked"}> <span>${bi(T.consent)}</span></label>
          </div>
        </section>
        <div class="jf-footer ma-footer">
          <button type="submit" class="btn btn-primary jf-submit">${bi(T.save)}</button>
          <p class="jf-send-error" aria-live="polite"></p>
        </div>
      </form>
      <div class="ma-admin"></div>`;

    const form = root.querySelector(".ma-profile");
    // the field: one box like the join form's; a click shows the whole list (by area), typing narrows it
    const areaInp = form.querySelector("#pArea"), areaList = form.querySelector("#pAreaList"), areaOut = form.field_area;
    const AREA_ORDER = AREA_GROUPS.flatMap((g) => Object.keys(g.items));
    let areaHits = [], areaAt = -1, areaKeep = "";
    const areaClose = () => { areaList.hidden = true; areaInp.setAttribute("aria-expanded", "false"); areaInp.removeAttribute("aria-activedescendant"); areaAt = -1; };
    const areaShow = (all) => {
      const words = all ? [] : fold(areaInp.value).split(/\s+/).filter(Boolean);
      areaHits = AREA_ORDER.filter((k) => words.every((w) => areaText(k).includes(w)));
      areaList.innerHTML = areaHits.length ? AREA_GROUPS.map((g) => {
        const ks = areaHits.filter((k) => k in g.items);
        return ks.length ? `<li role="presentation" class="jf-pick-none ma-area-group">${esc(L(g.label))}</li>` +
          ks.map((k) => `<li role="option" id="pAreaO_${k}" data-k="${k}"${k === areaOut.value ? ' aria-selected="true"' : ""}>${esc(L(AREAS[k]))}</li>`).join("") : "";
      }).join("") : `<li class="jf-pick-none" role="presentation">${esc(L(T.areaNone))}</li>`;
      areaList.hidden = false; areaInp.setAttribute("aria-expanded", "true"); areaAt = -1;
    };
    const areaMark = (i) => {
      areaAt = i;
      areaList.querySelectorAll('[role="option"]').forEach((li, n) => li.setAttribute("aria-selected", n === i ? "true" : "false"));
      const li = areaList.querySelectorAll('[role="option"]')[i];
      if (li) { areaInp.setAttribute("aria-activedescendant", li.id); li.scrollIntoView({ block: "nearest" }); }
    };
    const areaPick = (k) => {
      areaOut.value = k; areaKeep = ""; areaInp.value = k ? L(AREAS[k]) : ""; areaClose();
      const box = areaInp.closest(".jf-field"); if (k) { box.classList.remove("has-error"); box.querySelector(".jf-error").textContent = ""; }
      areaOut.dispatchEvent(new Event("change", { bubbles: true }));
    };
    // on focus the box empties so typing searches at once (the chosen field shows in grey until then)
    const areaPh = areaInp.placeholder;
    areaInp.addEventListener("focus", () => { if (areaOut.value) { areaInp.placeholder = L(AREAS[areaOut.value]); areaInp.value = ""; } areaShow(true); });
    areaInp.addEventListener("click", () => { if (areaList.hidden) areaShow(!areaInp.value.trim()); });
    areaInp.addEventListener("input", () => { if (areaOut.value) areaKeep = areaOut.value; areaOut.value = areaInp.value.trim() ? "" : areaKeep; areaShow(!areaInp.value.trim()); });
    areaInp.addEventListener("keydown", (e) => {
      const n = areaList.querySelectorAll('[role="option"]').length;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (areaList.hidden) areaShow(true); else if (n) areaMark(e.key === "ArrowDown" ? (areaAt + 1) % n : (areaAt - 1 + n) % n); }
      else if (e.key === "Enter" && !areaList.hidden) { e.preventDefault(); const k = areaAt >= 0 ? areaHits[areaAt] : areaHits.length === 1 ? areaHits[0] : ""; if (k) areaPick(k); }
      else if (e.key === "Escape") areaClose();
    });
    areaList.addEventListener("mousedown", (e) => { const li = e.target.closest('[role="option"]'); e.preventDefault(); if (li) areaPick(li.dataset.k); });
    // leaving the box: one match is chosen; otherwise the box shows the chosen field again (or stays empty)
    areaInp.addEventListener("blur", () => {
      if (!areaOut.value && areaInp.value.trim() && areaHits.length === 1) areaPick(areaHits[0]);
      else { if (!areaOut.value && areaKeep) areaOut.value = areaKeep; areaInp.value = areaOut.value ? L(AREAS[areaOut.value]) : ""; areaClose(); }
      areaInp.placeholder = areaPh;
    });
    // the specialization is optional for a BA student and for someone whose highest degree is a BA
    function specOptional() {
      const st = form.stage.value;
      const higher = [...form.querySelectorAll('[name^="deg_ma_"], [name^="deg_phd_"], [name^="deg_postdoc_"]')].some((el) => /_(institution|field)$/.test(el.name) && el.value.trim());
      return st === "bachelor" || st === "md" || (["industry", "other"].includes(st) && !higher);
    }
    const specInp = form.querySelector("#pField"), specLabel = specInp.closest(".jf-field").querySelector(".jf-label");
    specLabel.insertAdjacentHTML("beforeend", ` <span class="jf-opt" hidden>(${bi(T.optional)})</span>`);
    const syncSpec = () => {
      const opt = specOptional();
      specInp.required = !opt;
      specLabel.querySelector(".jf-req").hidden = opt; specLabel.querySelector(".jf-opt").hidden = !opt;
      if (opt) { const box = specInp.closest(".jf-field"); box.classList.remove("has-error"); box.querySelector(".jf-error").textContent = ""; }
    };
    form.addEventListener("change", syncSpec);
    form.addEventListener("input", (e) => { if (/^deg_/.test(e.target.name || "")) syncSpec(); });
    syncSpec();
    form.querySelectorAll(".jf-step").forEach((s, i) => { s.textContent = i + 1; });
    // an institution abroad: its country and city (both needed)
    const placeBoxes = ["#pCountry", "#pCity"].map((id) => form.querySelector(id));
    const syncAbroad = () => placeBoxes.forEach((inp) => { const on = form.uni_select.value === ABROAD; inp.closest(".jf-field").hidden = !on; inp.required = on; });
    const otherBox = form.querySelector("#pUniOther").closest(".jf-field");
    const syncUni = () => { const typed = [OTHER, ABROAD].includes(form.uni_select.value); otherBox.hidden = !typed; form.uni_other.required = typed; syncAbroad(); };
    form.uni_select.addEventListener("change", syncUni);
    // in industry: the company and job title instead of a university
    const uniBox = form.uni_select.closest(".jf-field"), jobBoxes = ["#pCompany", "#pJobTitle"].map((id) => form.querySelector(id).closest(".jf-field"));
    const syncStage = () => {
      const ind = form.stage.value === "industry";
      uniBox.hidden = ind; form.uni_select.required = !ind;
      jobBoxes.forEach((b) => { b.hidden = !ind; }); form.company.required = ind;
      if (ind) { otherBox.hidden = true; form.uni_other.required = false; placeBoxes.forEach((inp) => { inp.closest(".jf-field").hidden = true; inp.required = false; }); }
      else syncUni();
    };
    form.stage.addEventListener("change", syncStage);
    syncStage();
    root.querySelector(".ma-signout").addEventListener("click", async () => { await sb.auth.signOut(); user = null; drawSignIn(""); });
    // fills the form again with the join answers in the empty fields; nothing is saved until «حفظ»
    const jf = root.querySelector(".ma-joinfill");
    if (jf) jf.addEventListener("click", () => { drawProfileForm({ ...p, ...joinFill }, { _fromJoin: true }); root.querySelector(".ma-prefilled")?.scrollIntoView({ block: "center" }); });
    // «Present» has no month
    const syncNow = (sel) => { const m = form[`${sel.name}_m`]; if (m) { m.disabled = sel.value === "now"; if (m.disabled) m.value = ""; } };
    form.querySelectorAll('select[name$="_to"]').forEach(syncNow);
    form.addEventListener("change", (e) => { if (/_to$/.test(e.target.name || "")) syncNow(e.target); });
    // «+ لقب آخر من هذا النوع»: shows the second box of that kind of degree
    form.querySelectorAll("[data-more]").forEach((b) => b.addEventListener("click", () => {
      const second = form.querySelectorAll(`details.ma-deg[data-level="${b.dataset.more}"]`)[1];
      if (second) { second.hidden = false; second.open = true; second.querySelector("input").focus(); }
      b.closest("p").hidden = true;
    }));
    // the degree's ticks: «Medicine (MD)» renames the box, «Double major» opens the second field
    form.addEventListener("change", (e) => {
      const n = e.target.name || "";
      if (/^deg_ba_\d_md$/.test(n)) { const h = e.target.closest("details").querySelector("summary h4 > span"), t = e.target.checked ? T.degreeMd : T.degreeBa; Object.assign(h.dataset, { ar: t.ar, en: t.en, he: t.he }); h.textContent = L(t); }
      if (/^deg_ma_\d_nothesis$/.test(n)) { const g = e.target.closest(".ma-deg-grid"); g.querySelectorAll(".ma-sup, .ma-research").forEach((x) => { x.hidden = e.target.checked; }); const add = g.querySelector(".ma-sup2-add"); if (add) add.hidden = e.target.checked || !g.querySelector(".ma-sup2").hidden; if (e.target.checked) g.querySelector(".ma-sup2").hidden = true; }
      if (/^deg_ba_\d_double$/.test(n)) { const f2 = form[n.replace(/_double$/, "_field2")]; f2.closest("label").hidden = !e.target.checked; if (e.target.checked) f2.focus(); }
    });
    form.querySelectorAll("[data-sup2]").forEach((b) => b.addEventListener("click", () => {
      const row = b.closest(".ma-deg-grid").querySelector(".ma-sup2"); row.hidden = false; b.closest("p").hidden = true; row.querySelector('input[name$="_sup2_first"]').focus();
    }));
    form.addEventListener("input", (e) => { if (e.target.classList && e.target.classList.contains("is-missing") && e.target.value.trim()) e.target.classList.remove("is-missing"); });
    form.addEventListener("change", (e) => { if (e.target.classList && e.target.classList.contains("is-missing") && e.target.value.trim()) e.target.classList.remove("is-missing"); });
    // research experience abroad: the country box (needed then)
    form.addEventListener("change", (e) => {
      const m = /^exp_(\d+)_abroad$/.exec(e.target.name || "");
      if (!m) return;
      const c = form[`exp_${m[1]}_country`];
      c.closest("label").hidden = !e.target.checked;
      if (e.target.checked) c.focus(); else { c.value = ""; const row = c.closest(".ma-deg"); row.classList.remove("has-error"); row.querySelector(".jf-error").textContent = ""; }
    });
    // research experience: the «Company or lab» example follows «Where?» (academia or industry)
    const orgPh = (sel) => { const org = form[sel.name.replace(/_sector$/, "_org")]; if (org) org.placeholder = sel.value === "academia" ? "e.g. Cohen Lab, Weizmann Institute" : "e.g. Google Research"; };
    form.querySelectorAll('select[name$="_sector"]').forEach(orgPh);
    form.addEventListener("change", (e) => { if (/^exp_\d+_sector$/.test(e.target.name || "")) orgPh(e.target); });
    // «+ إضافة خبرة»: shows the next empty experience row (up to 5)
    const expAdd = form.querySelector(".ma-exp-add");
    if (expAdd) expAdd.addEventListener("click", () => {
      const next = form.querySelector(".ma-exp .ma-deg[hidden]");
      if (next) { next.hidden = false; next.querySelector("input").focus(); }
      if (!form.querySelector(".ma-exp .ma-deg[hidden]")) expAdd.closest("p").remove();
    });
    // A box with a list to pick from, or «Other» to type your own (the specialization, and each degree's field and
    // specialization): a click shows the whole list, typing narrows it, «Use "…"» keeps what was typed, and leaving
    // an empty box brings back what was there. groups() → [{ title, items: [{ v: shown & saved, s: text to search }] }]
    let pickN = 0;
    function freePick(inp, groups, extras) {
      let ul = inp.parentElement.querySelector(":scope > .jf-pick-list");
      if (!ul) { const w = document.createElement("span"); w.className = "jf-pick"; inp.before(w); ul = document.createElement("ul"); ul.className = "jf-pick-list"; ul.hidden = true; w.append(inp, ul); }
      const id = inp.id || (inp.id = `pick${++pickN}`);
      ul.id = `${id}List`; ul.setAttribute("role", "listbox");
      Object.assign(inp, { autocomplete: "off" }); inp.setAttribute("role", "combobox"); inp.setAttribute("aria-autocomplete", "list"); inp.setAttribute("aria-controls", ul.id); inp.setAttribute("aria-expanded", "false");
      const ph = inp.placeholder;
      let items = [], at = -1, keep = inp.value, free = false;
      const close = () => { ul.hidden = true; inp.setAttribute("aria-expanded", "false"); inp.removeAttribute("aria-activedescendant"); at = -1; };
      const show = () => {
        const q = inp.value.trim(), words = fold(q).split(/\s+/).filter(Boolean), all = groups();
        const hit = all.map((g) => ({ ...g, items: g.items.filter((x) => words.every((w) => fold(x.s || x.v).includes(w))) })).filter((g) => g.items.length);
        const exact = all.some((g) => g.items.some((x) => x.v.toLowerCase() === q.toLowerCase()));
        items = hit.flatMap((g) => g.items.map((x) => x.v)).concat(q && !exact ? [{ use: q }] : q ? [] : [...(extras || []), { other: true }]);
        let n = 0;
        const li = (it) => `<li role="option" id="${id}O${n}" data-n="${n++}"${typeof it === "string" ? "" : ' class="jf-pick-otheropt"'}>${esc(typeof it === "string" ? it : it.use ? L(T.specUse).replace("%s", it.use) : it.label ? L(it.label) : L(T.specOther))}</li>`;
        ul.innerHTML = hit.map((g) => (g.title && hit.length > 1 ? `<li role="presentation" class="jf-pick-none ma-area-group">${esc(g.title)}</li>` : "") + g.items.map((x) => li(x.v)).join("")).join("")
          + items.slice(n).map(li).join("");
        ul.hidden = false; inp.setAttribute("aria-expanded", "true"); at = -1;
      };
      const mark = (i) => {
        at = i;
        const opts = ul.querySelectorAll('[role="option"]');
        opts.forEach((o, k) => o.setAttribute("aria-selected", k === i ? "true" : "false"));
        if (opts[i]) { inp.setAttribute("aria-activedescendant", opts[i].id); opts[i].scrollIntoView({ block: "nearest" }); }
      };
      const done = (v) => { inp.value = v; keep = v; inp.placeholder = ph; close(); inp.dispatchEvent(new Event("input", { bubbles: true })); };
      const pick = (it) => {
        if (typeof it === "string") { if (extras) extras.forEach((x) => x.off && x.off()); return done(it); }
        if (it.use) return done(it.use);
        if (it.on) it.on();
        free = true; keep = ""; inp.value = ""; inp.placeholder = L(it.type || T.specType); close(); inp.focus(); // «Other» (or abroad): an empty box to type in
      };
      inp.addEventListener("focus", () => { if (free) return; if (inp.value) { inp.placeholder = inp.value; inp.value = ""; } show(); });
      inp.addEventListener("click", () => { if (ul.hidden && !free) show(); });
      inp.addEventListener("input", (e) => { if (e.isTrusted && !free) show(); });
      inp.addEventListener("keydown", (e) => {
        const n = ul.querySelectorAll('[role="option"]').length;
        if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); free = false; if (ul.hidden) show(); else if (n) mark(e.key === "ArrowDown" ? (at + 1) % n : (at - 1 + n) % n); }
        else if (e.key === "Enter") { e.preventDefault(); if (!ul.hidden && at >= 0) pick(items[at]); else if (inp.value.trim()) done(inp.value.trim()); }
        else if (e.key === "Escape") close();
      });
      ul.addEventListener("mousedown", (e) => { const o = e.target.closest('[role="option"]'); e.preventDefault(); if (o) pick(items[+o.dataset.n]); });
      ul.addEventListener("click", (e) => e.preventDefault()); // (inside a <label>: a click on the list mustn't reopen it)
      inp.addEventListener("blur", () => {
        const q = inp.value.trim(), hit = groups().flatMap((g) => g.items).find((x) => x.v.toLowerCase() === q.toLowerCase());
        if (q) keep = hit ? hit.v : q;
        free = false; inp.value = keep; inp.placeholder = ph; close();
        inp.dispatchEvent(new Event("input", { bubbles: true }));
      });
    }
    // the lists: fields (by area group) and specializations (the given field's first)
    let specs = [];
    const areaOfText = (t) => Object.keys(AREAS).find((k) => AREAS[k].en.toLowerCase() === String(t || "").trim().toLowerCase()) || "";
    const fieldGroups = () => AREA_GROUPS.map((g) => ({ title: L(g.label), items: Object.keys(g.items).map((k) => ({ v: AREAS[k].en, s: [AREAS[k].en, AREAS[k].ar, AREAS[k].he].join(" ") })) }));
    const specGroups = (area) => () => {
      const it = (x) => ({ v: x.en, s: [x.en, x.ar, x.he].join(" ") }), a = area();
      const mine = specs.filter((x) => a && x.area === a).map(it), rest = specs.filter((x) => !a || x.area !== a).map(it);
      return [{ title: a ? L(AREAS[a]) : "", items: mine }, { title: L(T.otherFields), items: rest }];
    };
    fetch("data/specializations.json").then((r) => r.json()).then((t) => { specs = t; }).catch(() => {});
    freePick(form.querySelector("#pField"), specGroups(() => form.field_area.value));
    // each degree's institution: the list (in English), «Institution abroad» (opens its country) or «Other»
    const instGroups = () => [{ title: "", items: UNIVERSITIES.filter((u) => u !== ABROAD).map((u) => ({ v: uniEn(u), s: [uniEn(u), u].join(" ") })) }];
    form.querySelectorAll('input[name^="deg_"][name$="_institution"]').forEach((f) => {
      const box = form[f.name.replace(/_institution$/, "_country")].closest("label");
      freePick(f, instGroups, [{ label: T.instAbroad, type: T.instAbroadType, on: () => { box.hidden = false; }, off: () => { box.hidden = true; box.querySelector("input").value = ""; } }]);
    });
    // each degree: its field, then its specialization (that field's first)
    form.querySelectorAll('input[name^="deg_"][name$="_field2"]').forEach((f) => freePick(f, fieldGroups));
    form.querySelectorAll('input[name^="deg_"][name$="_field"]').forEach((f) => {
      freePick(f, fieldGroups);
      const sp = form[f.name.replace(/_field$/, "_spec")];
      if (sp) freePick(sp, specGroups(() => areaOfText(f.value)));
    });
    keywordBox(form.querySelector(".jf-kw-wrap:not(.ma-outside)"), form.querySelector('input[name="interests"]'));
    keywordBox(form.querySelector(".jf-kw-wrap.ma-outside"), form.querySelector('input[name="hobbies"]'), { load: () => Promise.resolve(HOBBIES), placeholder: T.outsidePh });

    let photoBlob = null;
    form.querySelector('input[type="file"]').addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      photoBlob = await squareJpeg(file);
      const prev = form.querySelector(".ma-photo");
      const img = document.createElement("img");
      img.className = "ma-photo";
      img.src = URL.createObjectURL(photoBlob);
      prev.replaceWith(img);
      drawPreview();
    });

    // Live preview: the profile as the directory will show it, redrawn as the member types
    const layout = document.createElement("div");
    layout.className = "ma-layout";
    form.before(layout);
    layout.append(form);
    const aside = document.createElement("aside");
    aside.className = "ma-preview";
    aside.id = "maPreview";
    layout.append(aside);
    form.querySelector("h2").insertAdjacentHTML("afterend", `<p class="ma-preview-jump"><a href="#maPreview">${bi(T.previewJump)}</a></p>`);
    function drawPreview() {
      const v = (n) => ((form[n] && form[n].value) || "").trim();
      const cur = {
        ...p,
        name_ar: [v("first_ar"), v("last_ar")].filter(Boolean).join(" ") || "…", name_en: [v("first_en"), v("last_en")].filter(Boolean).join(" "),
        university: v("stage") === "industry" ? "" : form.uni_select.value === OTHER ? v("uni_other") : form.uni_select.value === ABROAD ? v("uni_other") || ABROAD : v("uni_select"),
        company: v("stage") === "industry" ? v("company") : "", job_title: v("stage") === "industry" ? v("job_title") : "",
        stage: v("stage"), field_area: v("field_area"), field: v("field"), interests: v("interests"), hobbies: v("hobbies"), bio: v("bio"),
        linkedin: v("linkedin"), website: v("website"), scholar: v("scholar"), cv: v("cv"), contact_email: contactVal(form, "contact_email") || "", phone: contactVal(form, "phone") || "",
        degree_ba: "", degree_ma: "", degree_phd: "", ...collect(form), hidden_links: LINKS.filter((k) => !form[`show_${k}`].checked),
        country: v("stage") !== "industry" && form.uni_select.value === ABROAD ? v("country") : "", city: v("stage") !== "industry" && form.uni_select.value === ABROAD ? v("city") : "",
        looking_for: Object.keys(LOOKING).filter((k) => form[`look_${k}`].checked),
        photo_url: photoBlob ? form.querySelector("img.ma-photo").src : p.photo_url,
      };
      aside.innerHTML = `<h3 class="ma-preview-title">${bi(T.previewTitle)}</h3><div class="md-detail ma-preview-card" inert>${profileBody(cur)}</div>`;
      // how complete the profile is, and the next thing worth adding
      const steps = [
        [!!cur.photo_url, T.tipPhoto],
        [!!(v("first_ar") && v("last_ar") && v("first_en") && v("last_en")), T.tipNames],
        [!!((cur.university || cur.company) && cur.stage && cur.field_area && (cur.field || specOptional())), T.tipStudy],
        [!!cur.interests, T.tipInterests],
        [!!cur.bio, T.tipBio],
        [cur.degrees.length > 0 || !!cur.degree_ba, T.tipDegrees],
        [!!(cur.linkedin || cur.scholar || cur.website), T.tipLinks],
      ];
      const done = steps.filter(([ok]) => ok).length, pct = Math.round((done / steps.length) * 100), next = steps.find(([ok]) => !ok);
      form.querySelector(".ma-progress").innerHTML = `<div class="ma-progress-top"><strong>${bi(T.doneOf)} ${pct}%</strong>${next ? `<span>${bi(T.nextStep)} ${bi(next[1])}</span>` : `<span>${bi(T.allDone)}</span>`}</div>
        <div class="ma-progress-bar"><span style="width:${pct}%"></span></div>`;
      form.querySelector(".ma-count").textContent = `${v("bio").length} / 600`;
    }
    let previewQueued = false;
    const queuePreview = () => { if (!previewQueued) { previewQueued = true; setTimeout(() => { previewQueued = false; drawPreview(); }, 30); } };
    form.addEventListener("input", queuePreview);
    form.addEventListener("change", queuePreview);
    drawPreview();

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const msg = form.querySelector(".jf-send-error");
      msg.textContent = "";
      let ok = true;
      form.querySelectorAll("[required]").forEach((el) => {
        const box = el.closest(".jf-field");
        const bad = !el.value.trim();
        box.classList.toggle("has-error", bad);
        box.querySelector(".jf-error").textContent = bad ? L(T.required) : "";
        if (bad) ok = false;
      });
      // the names: the Arabic one in Arabic letters, the English one in English letters
      form.querySelectorAll("[data-script]").forEach((el) => {
        const box = el.closest(".jf-field"), err = box.querySelector(".jf-error"), msg = L(el.dataset.script === "ar" ? T.errArabic : T.errEnglish);
        if (el.value.trim() && !SCRIPTS[el.dataset.script].test(el.value.trim())) { box.classList.add("has-error"); err.textContent = msg; ok = false; }
        else if (err.textContent === msg) { box.classList.remove("has-error"); err.textContent = ""; }
      });
      // a degree or experience that has anything in it needs its starred boxes (empty ones are left out)
      const shownIn = (el, row) => { for (let x = el; x && x !== row; x = x.parentElement) if (x.hidden) return false; return !el.disabled; };
      form.querySelectorAll("details.ma-deg, .ma-exp .ma-deg").forEach((row) => {
        if (row.hidden) return;
        const typed = [...row.querySelectorAll('input:not([type="checkbox"]), select')].some((el) => shownIn(el, row) && !el.classList.contains("ma-month") && !/_(supervisor_title|sup2_title)$/.test(el.name) && el.value.trim());
        const missing = typed ? [...row.querySelectorAll("[data-req]")].filter((el) => shownIn(el, row) && !el.value.trim()) : [];
        // the supervisor and co-supervisor are optional (some don't have one yet), but once started they need all
        // three: title, first and last name
        row.querySelectorAll(".ma-sup").forEach((sup) => {
          if (!shownIn(sup, row)) return;
          const els = [...sup.querySelectorAll("select, input")];
          if (els.some((el) => el.value.trim())) missing.push(...els.filter((el) => !el.value.trim()));
        });
        row.querySelectorAll(".is-missing").forEach((el) => el.classList.remove("is-missing"));
        missing.forEach((el) => el.classList.add("is-missing"));
        const err = row.querySelector(":scope > .jf-error, :scope .jf-error");
        if (missing.length) { row.classList.add("has-error"); err.textContent = L(T.rowMissing); if (row.tagName === "DETAILS") row.open = true; ok = false; }
        else if (err.textContent === L(T.rowMissing)) { row.classList.remove("has-error"); err.textContent = ""; }
      });
      // research experience abroad: its country is needed
      form.querySelectorAll('input[name$="_abroad"][name^="exp_"]').forEach((cb) => {
        const row = cb.closest(".ma-deg"), c = form[cb.name.replace(/_abroad$/, "_country")], err = row.querySelector(".jf-error");
        if (cb.checked && !row.hidden && !c.value.trim()) { row.classList.add("has-error"); err.textContent = L(T.expCountryNeeded); ok = false; }
        else if (err.textContent === L(T.expCountryNeeded)) { row.classList.remove("has-error"); err.textContent = ""; }
      });
      // the profile is in English: no Arabic or Hebrew letters in the boxes marked data-english
      form.querySelectorAll(".jf-field, .ma-deg, .ma-degree").forEach((box) => {
        if (box.querySelector(".jf-field, .ma-deg, .ma-degree")) return; // (a section wrapping other boxes)
        const ins = [...box.querySelectorAll("[data-english]")];
        if (!ins.length) return;
        const bad = ins.some((i) => hasLetters(i.value)), err = box.querySelector(".jf-error");
        if (bad) { box.classList.add("has-error"); err.textContent = L(T.errEnglish); ok = false; }
        else if (err.textContent === L(T.errEnglish)) { box.classList.remove("has-error"); err.textContent = ""; }
      });
      // links: a real address, and LinkedIn / Scholar where they say so
      [["linkedin", /linkedin\.com\//i, T.errLinkedin], ["scholar", /scholar\.google\./i, T.errScholar], ["website", null, T.errUrl], ["cv", null, T.errUrl]].forEach(([n, re, msgT]) => {
        const val = (form[n].value || "").trim(), box = form[n].closest(".jf-field");
        const bad = !!val && (!/^(https?:\/\/)?[^\s.\/]+\.[^\s]+$/i.test(val) || (re && !re.test(val)));
        box.classList.toggle("has-error", bad);
        box.querySelector(".jf-error").textContent = bad ? L(msgT) : "";
        if (bad) ok = false;
      });
      // degrees and research experience: filled rows only; the research sentences in English
      const { degrees, experience } = collect(form);
      if (!form.consent.checked) { msg.textContent = L(T.errConsent); ok = false; }
      // who can see the profile: answered again at every save
      const vis = form.querySelector(".ma-vis"), visErr = vis.querySelector(".jf-error");
      if (!form.visibility.value) { vis.classList.add("has-error"); visErr.textContent = L(T.visChoose); ok = false; }
      else if (visErr.textContent === L(T.visChoose)) { vis.classList.remove("has-error"); visErr.textContent = ""; }
      // at least one way to reach them, shown on the profile: email, phone or LinkedIn
      const shown = (k) => form[k].value.trim() && form[`show_${k}`].checked;
      const reach = form.querySelector(".ma-contact"), reachErr = reach.querySelector(".ma-contact-error");
      if (!["contact_email", "phone", "linkedin"].some(shown)) { reach.classList.add("has-error"); reachErr.textContent = L(T.contactNeeded); ok = false; }
      else { reach.classList.remove("has-error"); reachErr.textContent = ""; }
      if (!ok) {
        const first = form.querySelector(".has-error");
        if (first) { const det = first.closest("details"); if (det) det.open = true; first.scrollIntoView({ behavior: "smooth", block: "center" }); }
        return;
      }
      const btn = form.querySelector(".jf-submit");
      btn.disabled = true; btn.innerHTML = bi(T.saving);
      try {
        let photo_url = p.photo_url || null;
        if (photoBlob) {
          const path = `${user.id}/avatar.jpg`;
          const up = await sb.storage.from("avatars").upload(path, photoBlob, { upsert: true, contentType: "image/jpeg" });
          if (up.error) throw up.error;
          photo_url = `${sb.storage.from("avatars").getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
        }
        const val = (n) => (form[n].value || "").trim() || null;
        const row = {
          id: user.id,
          name_ar: [val("first_ar"), val("last_ar")].filter(Boolean).join(" "), name_en: [val("first_en"), val("last_en")].filter(Boolean).join(" ") || null,
          first_ar: val("first_ar"), last_ar: val("last_ar"), first_en: val("first_en"), last_en: val("last_en"),
          university: val("stage") === "industry" ? null : form.uni_select.value === OTHER ? val("uni_other") : form.uni_select.value === ABROAD ? val("uni_other") || ABROAD : val("uni_select"),
          company: val("stage") === "industry" ? val("company") : null, job_title: val("stage") === "industry" ? val("job_title") : null,
          stage: val("stage"), field_area: val("field_area"), field: val("field"), interests: val("interests"), hobbies: val("hobbies"), bio: val("bio"),
          linkedin: val("linkedin"), website: val("website"), scholar: val("scholar"), contact_email: contactVal(form, "contact_email"),
          cv: val("cv"), hidden_links: LINKS.filter((k) => !form[`show_${k}`].checked),
          degree_ba: ((d) => (d ? [d.institution, d.field].filter(Boolean).join(", ").slice(0, 160) || null : null))(degrees.find((d) => d.level === "ba")),
          // (the older one-line fields keep "institution، field", for anything that still reads them)
          degree_ma: ((d) => (d ? [d.institution, d.field].filter(Boolean).join("، ").slice(0, 160) || null : null))(degrees.find((d) => d.level === "ma")),
          degree_phd: ((d) => (d ? [d.institution, d.field].filter(Boolean).join("، ").slice(0, 160) || null : null))(degrees.find((d) => d.level === "phd")),
          degrees: degrees.length ? degrees : null, experience: experience.length ? experience : null,
          phone: contactVal(form, "phone"), instagram: null, // (Instagram is no longer on the profile: an old one is cleared)
          visibility: form.visibility.value, photo_url,
          country: val("stage") !== "industry" && form.uni_select.value === ABROAD ? val("country") : null, city: val("stage") !== "industry" && form.uni_select.value === ABROAD ? val("city") : null,
          looking_for: Object.keys(LOOKING).filter((k) => form[`look_${k}`].checked),
        };
        // a hidden link the member emptied is sent as "" (removed); left out (null) would keep the stored one
        LINKS.forEach((k) => { if (row.hidden_links.includes(k) && row[k] == null) row[k] = ""; });
        let { data, error } = await sb.from("profiles").upsert(row).select().single();
        // an older database without these columns: save the rest
        if (error && /degrees|experience|first_|last_|hidden_links/.test(error.message || "") && /column/i.test(error.message || "")) {
          ["degrees", "experience", "first_ar", "last_ar", "first_en", "last_en", "hidden_links"].forEach((k) => delete row[k]);
          ({ data, error } = await sb.from("profiles").upsert(row).select().single());
        }
        if (error && /cv|degree_|phone|instagram|field_area/.test(error.message || "") && /column/i.test(error.message || "")) {
          ["cv", "degree_ba", "degree_ma", "degree_phd", "phone", "instagram", "field_area"].forEach((k) => delete row[k]);
          ({ data, error } = await sb.from("profiles").upsert(row).select().single());
        }
        if (error) throw error;
        // the saved row comes back without its hidden links (kept apart): the form keeps showing them
        LINKS.forEach((k) => { if ((row.hidden_links || []).includes(k) && row[k]) data[k] = row[k]; });
        drawProfileForm(data);
        root.querySelector(".jf-send-error").textContent = L(T.saved);
        loadAdminIfAny();
      } catch (err) {
        console.error(err);
        btn.disabled = false; btn.innerHTML = bi(T.save);
        // show the technical reason too, so problems can be reported precisely
        msg.textContent = `${L(T.errGeneric)} (${(err && (err.message || err.error_description || err.statusCode)) || err})`;
      }
    });

  }

  async function loadAdminIfAny() {
    const { data: admin } = await sb.rpc("is_admin");
    if (admin) drawAdmin();
  }

  // admins: approve or delete profiles waiting for review
  async function drawAdmin() {
    const box = root.querySelector(".ma-admin");
    if (!box) return;
    const { data } = await sb.from("profiles").select("*").eq("approved", false).order("created_at");
    const list = data || [];
    box.innerHTML = `<section class="jf-group ma-admin-group"><h2>${bi(T.adminTitle)} <span class="gallery-count">${list.length}</span></h2>
      ${list.length ? list.map((p) => `
        <div class="ma-pending" data-id="${p.id}">
          ${avatar(p, "ma-pending-photo")}
          <div><strong>${esc(name(p))}</strong><span class="muted">${esc([stageLabel(p.stage), p.university, p.field].filter(Boolean).join(" · "))}</span></div>
          <span class="ma-pending-actions"><button type="button" class="btn btn-primary btn-small ma-approve">${bi(T.approve)}</button><button type="button" class="btn btn-ghost btn-small ma-reject">${bi(T.reject)}</button></span>
        </div>`).join("") : `<p class="muted">${bi(T.adminNone)}</p>`}
      </section>`;
    box.querySelectorAll(".ma-pending").forEach((row) => {
      row.querySelector(".ma-approve").addEventListener("click", async () => {
        const { error } = await sb.from("profiles").update({ approved: true }).eq("id", row.dataset.id);
        if (!error) row.remove();
      });
      row.querySelector(".ma-reject").addEventListener("click", async () => {
        if (!confirm(L(T.confirmDelete))) return;
        await sb.storage.from("avatars").remove([`${row.dataset.id}/avatar.jpg`]);
        const { error } = await sb.from("profiles").delete().eq("id", row.dataset.id);
        if (!error) row.remove();
      });
    });
  }

  sb.auth.onAuthStateChange((event, sess) => {
    if (mode === "account" && event === "SIGNED_IN" && sess && (!user || user.id !== sess.user.id)) { user = sess.user; loadAccount(); }
  });
  if (mode === "account") loadAccount();
  else loadDirectory();
})();
