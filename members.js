/*
  SANAD member directory (members.html) and member account (account.html).
  Data, logins and photos live in Supabase (see supabase/schema.sql for tables and access rules).
  The key below is the public "publishable" key: it is meant to be in the website. Access is
  controlled by the database rules, so a member can only change their own profile.
*/
(async function () {
  const SUPABASE_URL = "https://mcsykbnppqvstavcrrzd.supabase.co";
  const SUPABASE_KEY = "sb_publishable__mkK7bbpu4SJ5B1R8_tRig_SVBFyhir";
  const root = document.getElementById("membersApp");
  if (!root || !window.supabase) return;
  // Hidden until switched on in data/site.json (or its opening date); ?preview=1 lets the team test it meanwhile
  const preview = new URLSearchParams(location.search).has("preview");
  if (!preview) {
    let md = {};
    try { md = (await (await fetch("data/site.json", { cache: "no-cache" })).json()).memberDirectory || {}; } catch (e) {}
    const open = md.enabled || (md.openOn && new Date() >= new Date(md.openOn + "T00:00:00"));
    if (!open) {
      const soon = { ar: "دليل أعضاء سند قادم قريبًا 🌿", en: "The SANAD member directory is coming soon 🌿" };
      const soonText = { ar: "نعمل على مساحة يتعرّف فيها أعضاء سند على بعضهم البعض. تابعونا!", en: "We're building a space for SANAD members to find each other. Stay tuned!" };
      const lang = document.documentElement.lang === "ar" ? "ar" : "en";
      document.getElementById("membersTitle").textContent = soon[lang];
      document.getElementById("membersIntro").textContent = soonText[lang];
      root.innerHTML = '<a class="btn btn-primary" href="index.html">' + (lang === "en" ? "Back to home" : "العودة إلى الرئيسية") + "</a>";
      return;
    }
  }
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  const mode = root.dataset.mode; // "directory" | "account" | "admin"

  // ---------- text ----------
  const T = {
    dirTitle: { ar: "دليل أعضاء سند", en: "SANAD member directory" },
    dirIntro: { ar: "تعرّفوا على الباحثات والباحثين في مجتمع سند، وابحثوا حسب المجال أو الجامعة أو المرحلة الأكاديمية.", en: "Meet the researchers of the SANAD community and search by field, university or academic stage." },
    accTitle: { ar: "حسابي", en: "My account" },
    accIntro: { ar: "سجّلوا الدخول برمز يصل إلى بريدكم الإلكتروني، ثم أنشئوا ملفكم في دليل الأعضاء أو عدّلوه.", en: "Sign in with a code sent to your email, then create or edit your profile in the member directory." },
    search: { ar: "ابحثوا بالاسم أو المجال أو الاهتمامات…", en: "Search by name, field or interests…" },
    allUnis: { ar: "كل الجامعات", en: "All universities" },
    allStages: { ar: "كل المراحل", en: "All stages" },
    fArea: { ar: "المجال", en: "Field", he: "תחום" },
    fInterest: { ar: "الاهتمامات البحثية", en: "Research interests", he: "תחומי עניין" },
    fUni: { ar: "الجامعة", en: "University", he: "מוסד" },
    fStage: { ar: "المرحلة", en: "Stage", he: "שלב" },
    fSearch: { ar: "ابحثوا في القائمة…", en: "Search the list…", he: "חפשו ברשימה…" },
    fClear: { ar: "مسح", en: "Clear", he: "ניקוי" },
    fClearAll: { ar: "✕ مسح كل الفلاتر", en: "✕ Clear all filters", he: "✕ ניקוי כל המסננים" },
    fNone: { ar: "لا نتائج", en: "No matches", he: "אין תוצאות" },
    count: { ar: "عضوًا وعضوة", en: "members" },
    none: { ar: "لا توجد نتائج.", en: "No results." },
    empty: { ar: "لا توجد ملفات منشورة بعد. كونوا أول من ينضم!", en: "No profiles yet. Be the first to join!" },
    myHidden: { ar: "ملفكم لا يظهر هنا لأنه مخفي. يمكنكم جعله عامًّا من «ملفي».", en: "Your profile isn't shown here because it's hidden. You can make it public in My profile." },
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
    kwPlaceholder: { ar: "e.g. Computer Vision", en: "e.g. Computer Vision", he: "e.g. Computer Vision" },
    kwHint: { ar: "كلمات مفتاحية بالإنجليزية، مثل Google Scholar (حتى 5). اختاروا من القائمة أو اكتبوا جديدة واضغطوا Enter.", en: "Keywords in English, like on Google Scholar (up to 5). Pick from the list or type a new one and press Enter.", he: "מילות מפתח באנגלית, כמו ב־Google Scholar (עד 5). בחרו מהרשימה או כתבו חדשה ולחצו Enter." },
    kwNew: { ar: "إضافة «%s»", en: "Add “%s”", he: "הוספת „%s”" },
    kwMax: { ar: "وصلتم إلى الحدّ الأقصى", en: "That's the most you can add", he: "הגעתם למקסימום" },
    kwRemove: { ar: "إزالة", en: "Remove", he: "הסרה" },
    university: { ar: "الجامعة / المؤسسة", en: "University / institution" },
    uniOther: { ar: "اسم المؤسسة بالإنجليزية", en: "Institution name, in English", he: "שם המוסד באנגלית" },
    stage: { ar: "المرحلة الأكاديمية", en: "Academic stage" },
    field: { ar: "التخصص بالتحديد", en: "Specialization", he: "התמחות" },
    fieldHint: { ar: "بالإنجليزية: اختاروا من القائمة أو اكتبوا تخصصكم، مثلًا: Neuroscience", en: "In English: pick from the list or type it, e.g. Neuroscience", he: "באנגלית: בחרו מהרשימה או כתבו, למשל: Neuroscience" },
    enNote: { ar: "ملفكم في الدليل بالإنجليزية، واسمكم بالعربية يظهر تحت اسمكم بالإنجليزية. لذلك اكتبوا كل التفاصيل بالإنجليزية.", en: "Your directory profile is in English, with your Arabic name under your English one, so please write everything in English.", he: "הפרופיל במדריך הוא באנגלית, והשם בערבית מופיע מתחת לשם באנגלית, לכן כתבו את כל הפרטים באנגלית." },
    interests: { ar: "الاهتمامات البحثية", en: "Research interests", he: "תחומי עניין מחקריים" },
    bio: { ar: "نبذة قصيرة بالإنجليزية", en: "Short bio, in English", he: "כמה מילים עליך, באנגלית" },
    errEnglish: { ar: "يرجى الكتابة بالإنجليزية", en: "Please write in English", he: "נא לכתוב באנגלית" },
    photo: { ar: "صورة شخصية", en: "Profile photo" },
    photoHint: { ar: "تُقصّ تلقائيًا إلى مربّع.", en: "Cropped to a square automatically." },
    choosePhoto: { ar: "اختيار صورة", en: "Choose photo" },
    linkedin: { ar: "رابط لينكدإن", en: "LinkedIn link" },
    website: { ar: "موقع شخصي", en: "Personal website" },
    scholar: { ar: "رابط Google Scholar", en: "Google Scholar link" },
    cv: { ar: "رابط للسيرة الذاتية (CV)", en: "Link to your CV" },
    contactTitle: { ar: "أزرار التواصل في ملفي", en: "Contact buttons on my profile" },
    contactHint: { ar: "كلها اختيارية. ما تكتبونه هنا يظهر لكل من يزور الدليل إذا كان ملفكم عامًا، فامسحوا ما لا تريدون نشره.", en: "All optional. Whatever you fill in here is shown to everyone who visits the directory if your profile is public, so clear anything you don't want published." },
    prefilled: { ar: "عبّأنا البريد والهاتف من استمارة الانضمام. راجعوهما قبل الحفظ.", en: "We filled in the email and phone from your join form. Check them before saving." },
    phone: { ar: "رقم هاتف (زرّ واتساب)", en: "Phone (WhatsApp button)" },
    instagram: { ar: "حساب إنستغرام", en: "Instagram account" },
    btnEmail: { ar: "البريد", en: "Email" },
    btnWhatsApp: { ar: "واتساب", en: "WhatsApp" },
    btnCall: { ar: "اتصال", en: "Call" },
    fieldArea: { ar: "المجال", en: "Field", he: "תחום" },
    allAreas: { ar: "كل المجالات", en: "All fields", he: "כל התחומים" },
    allOf: { ar: "كل", en: "All of", he: "כל" },
    areaSearch: { ar: "🔍 ابحثوا عن مجالكم، مثلًا: أعصاب، برمجة، صيدلة", en: "🔍 Search for your field, e.g. neuroscience, coding, pharmacy", he: "🔍 חפשו את התחום, למשל: מוח, תוכנה, רוקחות" },
    areaNone: { ar: "لم نجد مجالًا بهذا الاسم. اختاروا الأقرب، أو «مجال آخر».", en: "No field by that name. Pick the closest, or \"Another field\".", he: "לא מצאנו תחום בשם הזה. בחרו את הקרוב ביותר, או \"תחום אחר\"." },
    volunteer: { ar: "متطوّع/ة في سند", en: "SANAD volunteer", he: "מתנדב/ת בסנד" },
    copyLink: { ar: "نسخ رابط الملف", en: "Copy profile link", he: "העתקת קישור לפרופיל" },
    copied: { ar: "نُسخ الرابط ✓", en: "Link copied ✓", he: "הקישור הועתק ✓" },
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
    degField: { ar: "التخصص", en: "Field", he: "תחום" },
    degSupervisor: { ar: "المرشد/ة", en: "Supervisor", he: "מנחה" },
    degHost: { ar: "المختبر / الباحث/ة المستضيف/ة", en: "Lab / host (PI)", he: "מעבדה / חוקר/ת מארח/ת" },
    degYears: { ar: "السنوات", en: "Years", he: "שנים" },
    degResearch: { ar: "عن البحث، بجملة", en: "The research, in one sentence", he: "על המחקר, במשפט אחד (באנגלית)" },
    expTitle: { ar: "الخبرة البحثية", en: "Research experience", he: "ניסיון מחקרי" },
    expHint: { ar: "بالإنجليزية. الخبرة في مجال البحث فقط، مثلًا: R&D في شركة، مساعد/ة بحث، إدارة مختبر. حتى 3.", en: "In English. Research experience only, e.g. R&D at a company, research assistant, lab manager. Up to 3.", he: "באנגלית. ניסיון מחקרי בלבד, למשל: R&D בחברה, עוזר/ת מחקר, ניהול מעבדה. עד 3." },
    expRole: { ar: "الدور", en: "Role", he: "תפקיד" },
    expOrg: { ar: "الشركة أو المختبر", en: "Company or lab", he: "חברה או מעבדה" },
    expSummary: { ar: "عن العمل، بجملة", en: "The work, in one sentence", he: "על העבודה, במשפט אחד (באנגלית)" },
    yearFrom: { ar: "من سنة", en: "From", he: "משנה" },
    yearTo: { ar: "حتى سنة", en: "To", he: "עד שנה" },
    yearNow: { ar: "حتى الآن", en: "Present", he: "עד היום" },
    supTitle: { ar: "اللقب", en: "Title", he: "תואר" },
    showLink: { ar: "يظهر في ملفي", en: "Show on my profile", he: "מוצג בפרופיל שלי" },
    fromJoin: { ar: "عبّأنا لكم ما كتبتموه في استمارة الانضمام. راجِعوه وأكملوا الباقي.", en: "We filled in what you wrote in the join form. Check it and complete the rest.", he: "מילאנו את מה שכתבתם בטופס ההצטרפות. בדקו והשלימו את השאר." },
    secAbout: { ar: "عنكم", en: "About you", he: "עליכם" },
    secStudy: { ar: "الدراسة والبحث", en: "Studies and research", he: "לימודים ומחקר" },
    secLinks: { ar: "الروابط", en: "Links", he: "קישורים" },
    secShow: { ar: "الظهور في الدليل", en: "Showing in the directory", he: "הצגה במדריך" },
    linksHint: { ar: "تظهر أزرارًا في ملفكم.", en: "They show as buttons on your profile.", he: "יוצגו ככפתורים בפרופיל שלכם." },
    bioPh: { ar: "e.g. PhD student working on 3D computer vision. I enjoy teaching and mentoring.", en: "e.g. PhD student working on 3D computer vision. I enjoy teaching and mentoring.", he: "e.g. PhD student working on 3D computer vision. I enjoy teaching and mentoring." },
    addAnother: { ar: "+ لقب آخر من هذا النوع", en: "+ Another one of these", he: "+ עוד תואר מהסוג הזה" },
    addLevel: { ar: "+ إضافة", en: "+ Add", he: "+ הוספה" },
    errLinkedin: { ar: "يبدو أن هذا ليس رابط لينكدإن (linkedin.com/in/…)", en: "This doesn't look like a LinkedIn link (linkedin.com/in/…)", he: "זה לא נראה כמו קישור ללינקדאין (linkedin.com/in/…)" },
    errScholar: { ar: "يبدو أن هذا ليس رابط Google Scholar (scholar.google.com/…)", en: "This doesn't look like a Google Scholar link (scholar.google.com/…)", he: "זה לא נראה כמו קישור ל־Google Scholar (scholar.google.com/…)" },
    errUrl: { ar: "يرجى كتابة رابط صحيح", en: "Please enter a valid link", he: "נא לכתוב קישור תקין" },
    doneOf: { ar: "اكتمال ملفكم", en: "Your profile is complete", he: "הפרופיל הושלם" },
    nextStep: { ar: "الخطوة التالية:", en: "Next:", he: "הצעד הבא:" },
    tipPhoto: { ar: "أضيفوا صورة", en: "add a photo", he: "הוסיפו תמונה" },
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
    contactEmail: { ar: "بريد للتواصل (يظهر في ملفك)", en: "Contact email (shown on your profile)" },
    visibility: { ar: "ظهور ملفي", en: "My profile is" },
    visHidden: { ar: "مخفي: لا يظهر لأحد", en: "Hidden: not shown to anyone" },
    visPublic: { ar: "عام: يظهر في دليل الأعضاء على موقع سند", en: "Public: shown in the members directory on the SANAD site" },
    consent: { ar: "أوافق على نشر هذه المعلومات في دليل أعضاء سند إذا اخترت «عام»، وأعلم أنه يمكنني إخفاؤها أو تعديلها أو حذفها في أي وقت.", en: "I agree to these details being shown in the SANAD members directory if I choose Public, and know I can hide, edit or delete them at any time." },
    save: { ar: "حفظ", en: "Save" },
    saving: { ar: "جارٍ الحفظ…", en: "Saving…" },
    saved: { ar: "تم الحفظ ✓", en: "Saved ✓" },
    deleteProfile: { ar: "حذف ملفي", en: "Delete my profile" },
    confirmDelete: { ar: "هل أنتم متأكدون من حذف ملفكم من الدليل؟", en: "Delete your profile from the directory?" },
    deleted: { ar: "تم حذف ملفكم.", en: "Your profile was deleted." },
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
    admTitle: { ar: "إدارة الأعضاء", en: "Manage members" },
    admIntro: { ar: "كل الملفات في مكان واحد: بحث، تعديل، موافقة، حذف وتصدير إلى Excel.", en: "Every profile in one place: search, edit, approve, delete and export to Excel." },
    admOnly: { ar: "هذه الصفحة للمسؤولين فقط.", en: "This page is for admins only." },
    admSignIn: { ar: "سجّلوا الدخول أولًا من صفحة حسابي.", en: "Please sign in first on the My account page." },
    admSearch: { ar: "ابحثوا بالاسم أو البريد أو المجال…", en: "Search by name, email or field…" },
    allStatus: { ar: "كل الحالات", en: "All statuses" },
    stApproved: { ar: "منشور", en: "Approved" },
    stPending: { ar: "بانتظار الموافقة", en: "Pending" },
    exportCsv: { ar: "تصدير إلى Excel", en: "Export to Excel" },
    colName: { ar: "الاسم", en: "Name" },
    colEmail: { ar: "بريد الدخول", en: "Sign-in email" },
    colStatus: { ar: "الحالة", en: "Status" },
    colJoined: { ar: "تاريخ الانضمام", en: "Joined" },
    edit: { ar: "تعديل", en: "Edit" },
    hide: { ar: "إخفاء", en: "Unpublish" },
    removePhoto: { ar: "حذف الصورة", en: "Remove photo" },
    published: { ar: "موافَق عليه", en: "Approved" },
    cancel: { ar: "إلغاء", en: "Cancel" },
    confirmDeleteOther: { ar: "حذف هذا الملف نهائيًا؟", en: "Delete this profile permanently?" },
    privacy: { ar: "نحفظ فقط ما تكتبونه هنا. يمكنكم تعديل ملفكم أو حذفه في أي وقت، ولا نشارك المعلومات خارج مجتمع سند.", en: "We only store what you enter here. You can edit or delete your profile anytime, and we don't share it outside SANAD." },
  };
  const STAGES = {
    bachelor: { ar: "بكالوريوس", en: "Bachelor's" }, master: { ar: "ماجستير", en: "Master's" },
    phd: { ar: "دكتوراه", en: "PhD" }, postdoc: { ar: "ما بعد الدكتوراه", en: "Postdoc" },
    faculty: { ar: "هيئة تدريسية", en: "Faculty" }, industry: { ar: "قطاع خاص / صناعة", en: "Industry" }, other: { ar: "آخر", en: "Other" },
  };
  // fields: a fixed list based on the OECD Fields of Science and Technology (FOS 2007), grouped by area,
  // so the directory can filter by them; the free-text «field» holds the exact specialization
  // (data/fields.json, the join form's field list, is a copy of this one: change both)
  const AREA_GROUPS = [
    { key: "nat", label: { ar: "العلوم الطبيعية", en: "Natural sciences", he: "מדעי הטבע" }, items: {
      math: { ar: "الرياضيات", en: "Mathematics", he: "מתמטיקה" },
      cs: { ar: "علوم الحاسوب والمعلومات", en: "Computer & information sciences", he: "מדעי המחשב והמידע" },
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
  const profileLink = (p) => `${location.origin}${location.pathname.replace(/[^/]*$/, "")}members.html?p=${p.id.slice(0, 8)}`;
  const badgeHtml = (p, en) => ((p.badges || []).includes("volunteer") ? `<span class="md-badge">🙋 ${esc(en ? T.volunteer.en : L(T.volunteer))}</span>` : "");
  // the same institutions as the join form (data/forms/join-new.json); older names are read as the new ones
  const UNIVERSITIES = ["جامعة بار إيلان", "جامعة بن غوريون", "معهد التخنيون", "جامعة تل أبيب", "جامعة تل حاي", "جامعة حيفا", "الجامعة العبرية في القدس", "الجامعة المفتوحة", "معهد وايزمان للعلوم", "كلية أورط براودة للهندسة", "جامعة خارج البلاد"];
  const UNI_RENAMED = { "التخنيون": "معهد التخنيون", "الجامعة العبرية": "الجامعة العبرية في القدس", "كلية تل حاي": "جامعة تل حاي" };
  const uniName = (u) => UNI_RENAMED[u] || u;
  // Profiles are in English (2026-12-12): the university's English name, for the directory
  const UNI_EN = { "جامعة بار إيلان": "Bar-Ilan University", "جامعة بن غوريون": "Ben-Gurion University of the Negev", "معهد التخنيون": "Technion – Israel Institute of Technology",
    "جامعة تل أبيب": "Tel Aviv University", "جامعة تل حاي": "Tel-Hai University", "جامعة حيفا": "University of Haifa", "الجامعة العبرية في القدس": "Hebrew University of Jerusalem",
    "الجامعة المفتوحة": "Open University of Israel", "معهد وايزمان للعلوم": "Weizmann Institute of Science", "كلية أورط براودة للهندسة": "ORT Braude College of Engineering", "جامعة خارج البلاد": "Abroad" };
  const uniEn = (u) => UNI_EN[uniName(u)] || u || "";
  const enUni = (s) => { let t = String(s || ""); Object.keys(UNI_RENAMED).concat(Object.keys(UNI_EN)).sort((a, b) => b.length - a.length).forEach((a) => { t = t.split(a).join(uniEn(a)); }); return t.replace(/،\s*/g, ", "); };
  const OTHER = "__other__";

  const lang = () => (["en", "he"].includes(document.documentElement.lang) ? document.documentElement.lang : "ar");
  // Hebrew falls back to English, then Arabic
  const L = (o) => { if (!o) return ""; const l = lang(); return o[l] || (l !== "ar" && o.en) || o.ar; };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const joinNote = (o) => `<p class="ma-members-only">${bi(o)} ${bi(T.notJoined)} <a href="join.html">${bi(T.joinForm)}</a></p>`;
  const bi = (o) => `<span data-ar="${esc(o.ar)}" data-en="${esc(o.en)}" data-he="${esc(o.he || "")}">${esc(L(o))}</span>`;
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
    if (mode === "admin" && all) drawAdminTable();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });

  const title = document.getElementById("membersTitle"), intro = document.getElementById("membersIntro");
  if (title) title.innerHTML = bi(mode === "account" ? T.accTitle : mode === "admin" ? T.admTitle : T.dirTitle);
  if (intro) intro.innerHTML = bi(mode === "account" ? T.accIntro : mode === "admin" ? T.admIntro : T.dirIntro);

  const { data: { session } } = await sb.auth.getSession();
  let user = session && session.user;

  const avatar = (p, cls) => p.photo_url
    ? `<img class="${cls}" src="${esc(p.photo_url)}" alt="" loading="lazy">`
    : `<span class="${cls} md-initial">${esc((p.name_en || p.name_ar || "").trim().charAt(0).toUpperCase())}</span>`; // (profiles are in English)
  const stageLabel = (s) => (STAGES[s] ? L(STAGES[s]) : "");
  // degrees with research (in detail) and research experience: lists of small objects (2026-12-degrees-experience.sql)
  const DEG_LEVELS = [["ma", "degreeMa"], ["phd", "degreePhd"], ["postdoc", "degreePostdoc"]];
  const ALL_LEVELS = [["ba", "degreeBa"], ...DEG_LEVELS];
  // each link can be hidden from the profile (hidden_links: "linkedin", "scholar", "website", "cv")
  const LINKS = ["linkedin", "scholar", "website", "cv"];
  const linkShown = (p, k) => !!p[k] && !arr(p.hidden_links).includes(k);
  // years as two parts (from, to; to may be "now"); older entries kept them in one "2019–2023" text
  const yearsOf = (x) => {
    if (x.from || x.to) return [x.from || "", x.to || ""];
    const mm = String(x.years || "").match(/(\d{4})?\s*[–-]?\s*(\d{4}|now|present)?/i) || [];
    return [mm[1] || "", /now|present/i.test(mm[2] || "") ? "now" : mm[2] || ""];
  };
  const yearsText = (x) => { const [f, t] = yearsOf(x); return [f, t === "now" ? "Present" : t].filter(Boolean).join("–"); };
  // supervisor's title (Dr. / Prof.) apart from the name; older entries had it in the name
  const supOf = (x) => {
    if (x.supervisor_title != null) return [x.supervisor_title, x.supervisor || ""];
    const mm = String(x.supervisor || "").match(/^\s*(prof|dr)\.?\s+(.*)$/i);
    return mm ? [mm[1].toLowerCase() === "prof" ? "Prof." : "Dr.", mm[2]] : ["", x.supervisor || ""];
  };
  const supText = (x) => supOf(x).filter(Boolean).join(" ");
  const arr = (v) => (Array.isArray(v) ? v : []);
  const hasLetters = (s) => /[\u0590-\u05FF\u0600-\u06FF]/.test(s || "");
  const degreesHtml = (p) => {
    const degs = arr(p.degrees), rows = [];
    // newest kind first (postdoc, PhD, master's, bachelor's); two of a kind: the later one first
    ALL_LEVELS.slice().reverse().forEach(([lv, t]) => {
      const mine = degs.filter((x) => x.level === lv).sort((a, b) => (yearsOf(b)[0] || "0").localeCompare(yearsOf(a)[0] || "0"));
      mine.forEach((d) => rows.push(`<div class="md-deg"><p><strong>${esc(T[t].en)}</strong>${[uniEn(d.institution), yearsText(d)].filter(Boolean).map((x) => ` · <span dir="auto">${esc(x)}</span>`).join("")}</p>
        ${d.field || d.supervisor ? `<p class="muted">${[d.field && `<span dir="auto">${esc(d.field)}</span>`, d.supervisor && `${esc((lv === "postdoc" ? T.degHost : T.degSupervisor).en)}: <span dir="auto">${esc(supText(d))}</span>`].filter(Boolean).join(" · ")}</p>` : ""}
        ${d.research ? `<p dir="ltr" class="md-deg-research">${esc(d.research)}</p>` : ""}</div>`));
      if (!mine.length && lv !== "postdoc" && p[`degree_${lv}`]) rows.push(`<div class="md-deg"><p><strong>${esc(T[t].en)}</strong> · <span dir="auto">${esc(p[`degree_${lv}`])}</span></p></div>`); // (older profiles)
    });
    const exp = arr(p.experience).map((x) => `<div class="md-deg"><p><strong dir="auto">${esc(x.role || "")}</strong>${[x.org, yearsText(x)].filter(Boolean).map((y) => ` · <span dir="auto">${esc(y)}</span>`).join("")}</p>
      ${x.summary ? `<p dir="ltr" class="md-deg-research">${esc(x.summary)}</p>` : ""}</div>`);
    return (rows.length ? `<div class="md-degrees"><h3>🎓 ${esc(T.degrees.en)}</h3>${rows.join("")}</div>` : "") +
      (exp.length ? `<div class="md-degrees"><h3>🔬 ${esc(T.expTitle.en)}</h3>${exp.join("")}</div>` : "");
  };
  const degreesText = (p) => [...arr(p.degrees), ...arr(p.experience)].map((d) => Object.values(d).join(" ")).join(" ");

  // ======================================================================
  // Directory
  // ======================================================================
  let cache = null;
  let me = null;
  async function loadDirectory() {
    root.innerHTML = `<p class="muted">…</p>`;
    if (user) {
      const r = await sb.from("profiles").select("*").eq("id", user.id).maybeSingle();
      me = r.data;
    }
    const { data, error } = await sb.from("profiles").select("*").eq("approved", true).eq("visibility", "public").order("name_ar");
    if (error) { root.innerHTML = `<p class="lead">${bi(T.errGeneric)}</p>`; return; }
    cache = (data || []).map((p) => ({ ...p, university: uniName(p.university) }));
    root.innerHTML = `
      <div class="md-toolbar">
        <input type="search" class="md-search" data-ph-ar="${esc(T.search.ar)}" data-ph-en="${esc(T.search.en)}" placeholder="${esc(L(T.search))}">
        <a class="btn btn-primary btn-small" href="account.html${preview ? "?preview=1" : ""}">${user ? bi(T.myAccount) : bi(T.joinDir)}</a>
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
    const want = new URLSearchParams(location.search).get("p");
    if (want) openProfile(cache.find((p) => p.id.startsWith(want.toLowerCase())));
  }

  // Filters: several choices in each (a profile matches any of them), and all the filters together
  const FILTERS = [
    ["area", T.fArea, (p) => (p.field_area in AREAS ? [p.field_area] : [])],
    ["interest", T.fInterest, (p) => (p.interests || "").split(/[,،]/).map((s) => s.trim()).filter(Boolean)],
    ["uni", T.fUni, (p) => (p.university ? [p.university] : [])],
    ["stage", T.fStage, (p) => (p.stage in STAGES ? [p.stage] : [])],
  ];
  const chosen = Object.fromEntries(FILTERS.map(([k]) => [k, new Set()]));
  const fKey = (k, v) => (k === "interest" ? v.toLowerCase() : v); // (interests: the same word in any case)
  const fLabel = (k, v) => (k === "area" ? L(AREAS[v]) : k === "stage" ? L(STAGES[v]) : v);
  // a filter's choices: what the profiles have, with how many have each
  function filterOptions(k) {
    const get = FILTERS.find((f) => f[0] === k)[2], counts = new Map(), names = new Map();
    cache.forEach((p) => new Set(get(p).map((v) => fKey(k, v))).forEach((key) => counts.set(key, (counts.get(key) || 0) + 1)));
    // (the spelling shown: the first one with capitals, "Computer Vision" rather than "computer vision")
    cache.forEach((p) => get(p).forEach((v) => { const key = fKey(k, v), had = names.get(key); if (!had || (had === had.toLowerCase() && v !== v.toLowerCase())) names.set(key, v); }));
    // stages, fields and universities: the whole list always (0 = nobody yet); interests: the words in use
    let keys = [...counts.keys()];
    if (k === "stage") keys = Object.keys(STAGES);
    else if (k === "area") keys = AREA_GROUPS.flatMap((g) => Object.keys(g.items)).concat(Object.keys(OLD_AREAS).filter((a) => counts.has(a)));
    else if (k === "uni") keys = [...UNIVERSITIES, ...keys.filter((u) => !UNIVERSITIES.includes(u)).sort()];
    else keys.sort((a, b) => counts.get(b) - counts.get(a) || names.get(a).localeCompare(names.get(b)));
    return keys.map((key) => ({ key, label: fLabel(k, names.get(key) || key), n: counts.get(key) || 0, group: k === "area" && groupOf(key) ? L(groupOf(key).label) : "" }));
  }
  function drawFilters() {
    const box = root.querySelector(".md-filters");
    const active = FILTERS.some(([k]) => chosen[k].size);
    box.innerHTML = FILTERS.map(([k, label]) => {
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
      if (e.target.closest(".md-clear-all")) { FILTERS.forEach(([k]) => chosen[k].clear()); drawFilters(); drawDirectory(); return; }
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
    note.textContent = !me ? "" : !me.approved ? L(T.myPending) : me.visibility !== "public" ? L(T.myHidden) : "";
    note.hidden = !note.textContent;

    const q = root.querySelector(".md-search").value.trim().toLowerCase();
    const list = cache.filter((p) =>
      FILTERS.every(([k, , get]) => !chosen[k].size || get(p).some((v) => chosen[k].has(fKey(k, v)))) &&
      (!q || [p.name_ar, p.name_en, p.field, areaLabel(p.field_area), p.interests, p.university, p.degree_ba, p.degree_ma, p.degree_phd, degreesText(p)].join(" ").toLowerCase().includes(q)));
    root.querySelector(".md-count").textContent = `${list.length} ${L(T.count)}`;
    root.querySelector(".md-grid").innerHTML = list.length
      ? list.map((p) => `
        <button type="button" class="md-card" data-id="${p.id}">
          ${avatar(p, "md-photo")}
          <span class="md-card-text">
          <strong dir="auto">${esc(p.name_en || p.name_ar)}</strong>
          ${p.name_en && p.name_ar ? `<span class="md-alt">${esc(p.name_ar)}</span>` : ""}
          <span lang="en" dir="ltr">${esc([STAGES[p.stage] && STAGES[p.stage].en, uniEn(p.university)].filter(Boolean).join(" · "))}</span>
          ${p.field || p.field_area ? `<span class="md-field" dir="auto">${esc(p.field || (AREAS[p.field_area] || {}).en || "")}</span>` : ""}
          ${badgeHtml(p, true)}
          </span>
        </button>`).join("")
      : `<p class="muted">${esc(L(cache.length ? T.none : T.empty))}</p>`;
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
        <p class="md-meta">${esc([STAGES[p.stage] && STAGES[p.stage].en, uniEn(p.university)].filter(Boolean).join(" · "))}</p>
        ${p.field || p.field_area ? `<p class="md-field" dir="auto">${esc([(AREAS[p.field_area] || {}).en, p.field].filter(Boolean).join(" · "))}</p>` : ""}
        ${p.bio ? `<p class="md-bio" dir="auto">${esc(p.bio)}</p>` : ""}
        ${interests.length ? `<ul class="chips md-chips">${interests.map((i) => `<li dir="auto">${esc(i)}</li>`).join("")}</ul>` : ""}
        ${degreesHtml(p)}
        <div class="md-links">
          ${linkShown(p, "cv") ? btn("btn-primary", safeUrl(p.cv), "cv", T.cvBtn.en) : ""}
          ${/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.contact_email || "") ? btn("btn-ghost", `mailto:${p.contact_email}`, "email", T.btnEmail.en, ` title="${esc(p.contact_email)}"`) : ""}
          ${waNumber(p.phone) ? btn("btn-ghost", `https://wa.me/${waNumber(p.phone)}`, "whatsapp", T.btnWhatsApp.en) + btn("btn-ghost", `tel:+${waNumber(p.phone)}`, "phone", T.btnCall.en, " ") : ""}
          ${linkShown(p, "linkedin") ? btn("btn-ghost", safeUrl(p.linkedin), "linkedin", "LinkedIn") : ""}
          ${linkShown(p, "website") ? btn("btn-ghost", safeUrl(p.website), "globe", T.website.en) : ""}
          ${linkShown(p, "scholar") ? btn("btn-ghost", safeUrl(p.scholar), "", "Google Scholar") : ""}
        </div>
        </div>`;
  }
  function openProfile(p) {
    if (!p) return;
    dlg.innerHTML = `
      <button type="button" class="md-close" aria-label="×">×</button>
      <div class="md-detail">${profileBody(p)}
        <p class="md-share"><button type="button" class="link md-copy" data-link="${esc(profileLink(p))}">🔗 ${esc(L(T.copyLink))}</button></p>
      </div>`;
    dlg.showModal();
    // the address bar shows this profile's own link while it's open
    try { history.replaceState(null, "", `?p=${p.id.slice(0, 8)}${preview ? "&preview=1" : ""}`); } catch (e) {}
  }
  dlg.addEventListener("close", () => { try { history.replaceState(null, "", preview ? "?preview=1" : location.pathname); } catch (e) {} });
  // copy a profile link (also used on «ملفي»)
  document.addEventListener("click", async (e) => {
    const b = e.target.closest(".md-copy");
    if (!b) return;
    const link = b.dataset.link;
    try { await navigator.clipboard.writeText(link); }
    catch (err) { const t = document.createElement("textarea"); t.value = link; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove(); }
    const old = b.innerHTML; b.textContent = L(T.copied); setTimeout(() => { b.innerHTML = old; }, 1800);
  });

  // ======================================================================
  // Account: sign in with an email code, then create/edit the profile
  // ======================================================================
  function drawSignIn(email) {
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
        <p class="jf-privacy">${bi(T.privacy)}</p>
      </div>`;
    const send = async (addr, errBox) => {
      // the email holds an 8-digit code (Supabase: Auth -> email OTP length; custom template) or, with Supabase's default template, a sign-in link back to this page
      const { error } = await sb.auth.signInWithOtp({ email: addr, options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname + location.search } });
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
  }

  async function loadAccount() {
    if (!user) return drawSignIn("");
    root.innerHTML = `<p class="muted">…</p>`;
    const [{ data: profile }, { data: admin }] = await Promise.all([
      sb.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      sb.rpc("is_admin"),
    ]);
    // a new profile starts with what the person wrote in the join form (or at least the sign-in email)
    let prefill = null;
    if (!profile) {
      let j = null;
      try { ({ data: j } = await sb.rpc("my_join_contact")); } catch (e) {}
      prefill = { contact_email: (j && j.email) || user.email || null, phone: (j && j.phone) || null };
      if (j && j.answers) { try { Object.assign(prefill, await fromJoinAnswers(j.answers)); } catch (e) {} }
    }
    drawProfileForm(profile, prefill);
    if (admin) drawAdmin();
  }

  // The join form's answers (stored by their question titles) -> profile fields. The titles come from the form's
  // own description (data/forms/join-new.json), so renaming a question there keeps this working.
  async function fromJoinAnswers(answers) {
    const get = (u) => fetch(u).then((r) => r.json());
    const [form, fields, specs] = await Promise.all([get("data/forms/join-new.json"), get("data/fields.json"), get("data/specializations.json")]);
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
    const area = fields.find((x) => x.ar === a("field"));
    out.field_area = area ? area.key : "";
    const spec = specs.find((x) => x.ar === a("specialization"));
    out.field = spec ? spec.en : a("specialization");
    out.interests = a("interests");
    out.bio = a("bio");
    out.linkedin = a("linkedin"); out.website = a("website"); out.scholar = a("scholar");
    if (a("show_links") === "لا") out.hidden_links = LINKS.slice(); // they said not to show their links
    if (a("want_profile") === "نعم") out.visibility = "public"; // they asked for a public profile in the form
    // the degree they are studying now
    const level = /طالب/.test(status) ? { "بكالوريوس": "ba", "ماجستير": "ma", "دكتوراه": "phd" }[degree] : out.stage === "postdoc" ? "postdoc" : "";
    if (level) out.degrees = [{ level, institution: uniEn(out.university), field: out.field, to: "now" }];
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
  function keywordBox(wrap, out) {
    const box = wrap.closest(".jf-field"), inp = wrap.querySelector("input"), chips = wrap.querySelector(".jf-kw-chips"), list = wrap.querySelector(".jf-pick-list");
    const max = 5;
    let words = (out.value || "").split(/[,،]/).map((s) => s.trim()).filter(Boolean).slice(0, max), known = [], items = [], active = -1;
    loadWords().then((k) => { known = k; words = words.map((w) => known.find((x) => x.toLowerCase() === w.toLowerCase()) || w); draw(); });
    const draw = () => {
      chips.innerHTML = words.map((w, n) => `<span class="jf-kw-chip" dir="auto">${esc(w)}<button type="button" data-n="${n}" aria-label="${esc(L(T.kwRemove))} ${esc(w)}">×</button></span>`).join("");
      out.value = words.join(", ");
      inp.placeholder = words.length >= max ? L(T.kwMax) : L(T.kwPlaceholder);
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

  function drawProfileForm(p, prefill) {
    const isNew = !p;
    p = p || { visibility: "hidden", ...(prefill || {}) };
    p = { ...p, university: uniName(p.university) };
    const uniKnown = !p.university || UNIVERSITIES.includes(p.university);
    // first and last name: stored apart (2026-12-profile-details.sql); an older profile has only the full name,
    // split at its first space until the member fixes it
    const split = (full) => { const s = String(full || "").trim(), i = s.indexOf(" "); return i < 0 ? [s, ""] : [s.slice(0, i), s.slice(i + 1)]; };
    const [fa, la] = p.first_ar != null ? [p.first_ar, p.last_ar || ""] : split(p.name_ar);
    const [fe, le] = p.first_en != null ? [p.first_en, p.last_en || ""] : split(p.name_en);
    // a year box: this year + 6 down to 1975 (the «to» box also has «Present»)
    const thisYear = new Date().getFullYear();
    const yearSel = (name, val, withNow) => `<select name="${name}" dir="ltr"><option value="">—</option>${withNow ? `<option value="now" ${val === "now" ? "selected" : ""}>${esc(L(T.yearNow))}</option>` : ""}${
      Array.from({ length: thisYear + 7 - 1975 }, (_, i) => String(thisYear + 6 - i)).map((y) => `<option ${y === String(val) ? "selected" : ""}>${y}</option>`).join("")}</select>`;
    // the degrees and research experience as typed (filled rows only)
    const collect = (form) => {
      const v = (n) => ((form[n] && form[n].value) || "").trim();
      const pick = (prefix, keys) => Object.fromEntries(keys.map((k) => [k, v(`${prefix}_${k}`)]).filter(([, x]) => x));
      const filled = (o) => Object.keys(o).some((k) => !["level", "supervisor_title"].includes(k));
      const degrees = ALL_LEVELS.flatMap(([lv]) => [0, 1].map((n) => ({ level: lv, ...pick(`deg_${lv}_${n}`, ["institution", "field", "supervisor_title", "supervisor", "from", "to", "research"]) }))).filter(filled);
      const experience = [0, 1, 2].map((n) => pick(`exp_${n}`, ["role", "org", "from", "to", "summary"])).filter(filled);
      return { degrees, experience };
    };
    const yearsBoxes = (prefix, x) => { const [f, t] = yearsOf(x); return `<label><span>${bi(T.yearFrom)}</span>${yearSel(`${prefix}_from`, f)}</label><label><span>${bi(T.yearTo)}</span>${yearSel(`${prefix}_to`, t, true)}</label>`; };
    const field = (id, label, input, opt) => `<div class="jf-field${opt && opt.wide ? " jf-wide" : ""}"><label class="jf-label" for="${id}">${bi(label)}${opt && opt.required ? ' <span class="jf-req">*</span>' : ` <span class="jf-opt">(${bi(T.optional)})</span>`}</label>${input}<p class="jf-error"></p></div>`;
    root.innerHTML = `
      <div class="ma-bar">
        <span class="muted">${bi(T.signedInAs)} <strong dir="ltr">${esc(user.email)}</strong></span>
        <span class="ma-bar-actions"><a class="btn btn-ghost btn-small" href="members.html${preview ? "?preview=1" : ""}">${bi(T.viewDir)}</a><button type="button" class="btn btn-ghost btn-small ma-signout">${bi(T.signOut)}</button></span>
      </div>
      ${isNew ? "" : `<p class="ma-status ${p.approved ? "is-ok" : ""}">${bi(p.approved ? T.statusApproved : T.statusPending)}</p>`}
      ${!isNew && p.approved && p.visibility === "public" ? `<p class="ma-mylink">${bi(T.myLink)} <a href="${esc(profileLink(p))}" dir="ltr">${esc(profileLink(p).replace(/^https?:\/\//, ""))}</a> <button type="button" class="link md-copy" data-link="${esc(profileLink(p))}">${bi(T.copyLink)}</button></p>` : ""}
      <form class="jf ma-profile" novalidate>
        <div class="ma-progress" aria-live="polite"></div>
        <section class="jf-group">
          <h2><span class="jf-step">1</span>${bi(T.secAbout)}</h2>
          ${prefill && prefill._fromJoin ? `<p class="ma-prefilled">${bi(T.fromJoin)}</p>` : ""}
          <p class="ma-en-note">🇬🇧 ${bi(T.enNote)}</p>
          <div class="ma-photo-row">
            ${avatar({ ...p, name_ar: p.name_ar || "؟" }, "ma-photo")}
            <div><label class="btn btn-ghost btn-small ma-photo-btn">${bi(T.choosePhoto)}<input type="file" accept="image/*" hidden></label><p class="jf-hint">${bi(T.photoHint)}</p></div>
          </div>
          <div class="jf-grid">
            ${field("pFirstAr", T.firstAr, `<input id="pFirstAr" name="first_ar" required maxlength="40" value="${esc(fa)}">`, { required: true })}
            ${field("pLastAr", T.lastAr, `<input id="pLastAr" name="last_ar" required maxlength="40" value="${esc(la)}">`, { required: true })}
            ${field("pFirstEn", T.firstEn, `<input id="pFirstEn" name="first_en" required maxlength="40" dir="ltr" value="${esc(fe)}">`, { required: true })}
            ${field("pLastEn", T.lastEn, `<input id="pLastEn" name="last_en" required maxlength="40" dir="ltr" value="${esc(le)}">`, { required: true })}
          </div>
        </section>
        <section class="jf-group">
          <h2><span class="jf-step">2</span>${bi(T.secStudy)}</h2>
          <div class="jf-grid">
            ${field("pUni", T.university, `<select id="pUni" name="uni_select" required><option value=""></option>${UNIVERSITIES.map((u) => `<option ${p.university === u ? "selected" : ""}>${esc(u)}</option>`).join("")}<option value="${OTHER}" ${!uniKnown ? "selected" : ""}>${esc(lang() === "en" ? "Other" : "أخرى")}</option></select>`, { required: true })}
            ${field("pUniOther", T.uniOther, `<input id="pUniOther" name="uni_other" maxlength="120" dir="ltr" data-english value="${esc(uniKnown ? "" : p.university)}">`)}
            ${field("pStage", T.stage, `<select id="pStage" name="stage" required><option value=""></option>${Object.keys(STAGES).map((k) => `<option value="${k}" ${p.stage === k ? "selected" : ""}>${esc(L(STAGES[k]))}</option>`).join("")}</select>`, { required: true })}
            ${field("pArea", T.fieldArea, `<input type="search" class="ma-area-search" aria-label="${esc(L(T.areaSearch))}" placeholder="${esc(L(T.areaSearch))}"><p class="jf-hint ma-area-none" hidden>${bi(T.areaNone)}</p><select id="pArea" name="field_area" required><option value=""></option>${AREA_GROUPS.map((g) => `<optgroup label="${esc(L(g.label))}">${Object.keys(g.items).map((k) => `<option value="${k}" ${p.field_area === k ? "selected" : ""}>${esc(L(g.items[k]))}</option>`).join("")}</optgroup>`).join("")}</select>`, { required: true })}
            ${field("pField", T.field, `<input id="pField" name="field" required maxlength="120" list="specList" autocomplete="off" dir="ltr" data-english value="${esc(p.field)}"><datalist id="specList"></datalist><span class="jf-hint">${bi(T.fieldHint)}</span>`, { required: true })}
            ${field("pInterests", T.interests, `<span class="jf-hint">${bi(T.kwHint)}</span><div class="jf-kw-wrap"><div class="jf-kw"><span class="jf-kw-chips"></span><input id="pInterests" class="jf-kw-input" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="pInterestsList" autocomplete="off" dir="auto" placeholder="${esc(L(T.kwPlaceholder))}"></div>
              <ul class="jf-pick-list" id="pInterestsList" role="listbox" hidden></ul></div><input type="hidden" name="interests" value="${esc(p.interests)}">`, { wide: true })}
            ${field("pBio", T.bio, `<textarea id="pBio" name="bio" rows="3" maxlength="600" dir="ltr" data-english placeholder="${esc(L(T.bioPh))}">${esc(p.bio)}</textarea><span class="jf-hint ma-count" dir="ltr">0 / 600</span>`, { wide: true })}
          </div>
        </section>
        <section class="jf-group">
          <h2><span class="jf-step">3</span>🎓 ${bi(T.degrees)}</h2>
          <div class="jf-grid">
            <fieldset class="jf-field jf-wide ma-degrees"><span class="jf-hint">${bi(T.degreesHint)}</span>
              <datalist id="uniList">${UNIVERSITIES.filter((u) => u !== "جامعة خارج البلاد").map((u) => `<option value="${esc(UNI_EN[u])}">${esc(u)}</option>`).join("")}</datalist>
              ${ALL_LEVELS.map(([lv, t]) => {
                // up to 2 of each kind of degree (e.g. two postdocs); the second shows when filled in or asked for
                const mine = arr(p.degrees).filter((x) => x.level === lv);
                // (an older profile has only one line, degree_ba / degree_ma / degree_phd: it starts the first box)
                if (!mine.length && p[`degree_${lv}`]) { const [i, f] = enUni(p[`degree_${lv}`]).split(/,\s*/); mine.push({ institution: i || "", field: f || "" }); }
                // open when filled in, or when the stage says they have (or are doing) this degree
                const fits = { ba: ["bachelor", "master", "phd", "postdoc", "faculty", "industry"], ma: ["master", "phd", "postdoc", "faculty"], phd: ["phd", "postdoc", "faculty"], postdoc: ["postdoc", "faculty"] }[lv].includes(p.stage);
                return [0, 1].map((n) => {
                  const d = mine[n] || {}, name = `deg_${lv}_${n}`, research = lv !== "ba";
                  const inp = (k, label, attrs) => `<label><span>${bi(label)}</span><input name="${name}_${k}" ${attrs} data-english value="${esc(k === "institution" ? enUni(d[k]) : d[k] || "")}"></label>`;
                  const has = Object.values(d).some(Boolean);
                  return `<details class="ma-deg" data-level="${lv}"${n && !has ? " hidden" : ""}${has || (!n && fits) ? " open" : ""}><summary><h4>${bi(T[t])}${n ? " 2" : ""}</h4><span class="ma-deg-add">${bi(T.addLevel)}</span></summary><div class="ma-deg-grid">
                  ${inp("institution", T.degInstitution, `list="uniList" maxlength="120" dir="ltr"${lv === "ba" ? ' placeholder="University of Haifa"' : ""}`)}
                  ${inp("field", T.degField, `list="specList" autocomplete="off" maxlength="120" dir="ltr"${lv === "ba" ? ' placeholder="Computer Science"' : ""}`)}
                  ${research ? (() => { const [st, sn] = supOf(d); return `<label class="ma-sup"><span>${bi(lv === "postdoc" ? T.degHost : T.degSupervisor)}</span><span class="ma-sup-row">
                    <select name="${name}_supervisor_title" aria-label="${esc(L(T.supTitle))}" dir="ltr">${["", "Dr.", "Prof."].map((x) => `<option value="${x}" ${x === st ? "selected" : ""}>${x || "—"}</option>`).join("")}</select>
                    <input name="${name}_supervisor" maxlength="100" dir="ltr" data-english placeholder="Full name" value="${esc(sn)}"></span></label>` })() : ""}
                  <span class="ma-years">${yearsBoxes(name, d)}</span>
                  ${research ? `<label class="ma-deg-wide"><span>${bi(T.degResearch)}</span><input name="${name}_research" maxlength="200" dir="ltr" data-english value="${esc(d.research || "")}"></label>` : ""}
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
              ${[0, 1, 2].map((n) => {
                const x = arr(p.experience)[n] || {}, shown = n === 0 || arr(p.experience).length > n;
                const inp = (k, label, attrs) => `<label><span>${bi(label)}</span><input name="exp_${n}_${k}" ${attrs} data-english value="${esc(x[k] || "")}"></label>`;
                return `<div class="ma-deg"${shown ? "" : " hidden"}><div class="ma-deg-grid">
                  ${inp("role", T.expRole, 'maxlength="80" dir="ltr" placeholder="Research Assistant"')}
                  ${inp("org", T.expOrg, 'maxlength="100" dir="ltr" placeholder="Google Research"')}
                  <span class="ma-years">${yearsBoxes(`exp_${n}`, x)}</span>
                  <label class="ma-deg-wide"><span>${bi(T.expSummary)}</span><input name="exp_${n}_summary" maxlength="160" dir="ltr" data-english value="${esc(x.summary || "")}"></label>
                </div><p class="jf-error"></p></div>`;
              }).join("")}
              ${arr(p.experience).length < 3 ? `<p><button type="button" class="link ma-exp-add">${bi(T.expAdd)}</button></p>` : ""}
            </fieldset>
          </div>
        </section>
        <section class="jf-group">
          <h2><span class="jf-step">5</span>${bi(T.secLinks)}</h2>
          <p class="jf-hint">${bi(T.linksHint)}</p>
          <div class="jf-grid">
            ${field("pLinkedin", T.linkedin, `<input id="pLinkedin" name="linkedin" dir="ltr" maxlength="300" placeholder="linkedin.com/in/…" value="${esc(p.linkedin)}"><label class="ma-showlink"><input type="checkbox" name="show_linkedin" ${arr(p.hidden_links).includes("linkedin") ? "" : "checked"}> ${bi(T.showLink)}</label>`)}
            ${field("pScholar", T.scholar, `<input id="pScholar" name="scholar" dir="ltr" maxlength="300" placeholder="scholar.google.com/citations?user=…" value="${esc(p.scholar)}"><label class="ma-showlink"><input type="checkbox" name="show_scholar" ${arr(p.hidden_links).includes("scholar") ? "" : "checked"}> ${bi(T.showLink)}</label>`)}
            ${field("pWebsite", T.website, `<input id="pWebsite" name="website" dir="ltr" maxlength="300" placeholder="https://…" value="${esc(p.website)}"><label class="ma-showlink"><input type="checkbox" name="show_website" ${arr(p.hidden_links).includes("website") ? "" : "checked"}> ${bi(T.showLink)}</label>`)}
            ${field("pCv", T.cv, `<input id="pCv" name="cv" dir="ltr" maxlength="300" placeholder="https://drive.google.com/…" value="${esc(p.cv)}"><label class="ma-showlink"><input type="checkbox" name="show_cv" ${arr(p.hidden_links).includes("cv") ? "" : "checked"}> ${bi(T.showLink)}</label><span class="jf-hint">${bi(T.cvHint)}</span>`)}
          </div>
        </section>
        <section class="jf-group">
          <h2><span class="jf-step">6</span>${bi(T.contactTitle)}</h2>
          <div class="jf-grid">
            <fieldset class="jf-field jf-wide ma-contact"><span class="jf-hint">${bi(T.contactHint)}</span>
              ${prefill && !prefill._fromJoin ? `<p class="ma-prefilled">${bi(T.prefilled)}</p>` : ""}
              <div class="jf-grid">
                ${field("pContact", T.contactEmail, `<input id="pContact" name="contact_email" type="email" dir="ltr" maxlength="200" placeholder="name@example.com" value="${esc(p.contact_email)}">`)}
                ${field("pPhone", T.phone, `<input id="pPhone" name="phone" type="tel" inputmode="tel" dir="ltr" maxlength="40" placeholder="050-123 4567" value="${esc(p.phone)}">`)}
              </div>
            </fieldset>
          </div>
        </section>
        <section class="jf-group">
          <h2><span class="jf-step">7</span>${bi(T.secShow)}</h2>
          <div class="jf-grid">
            <fieldset class="jf-field jf-wide"><legend class="jf-label">${bi(T.visibility)}</legend>
              <div class="jf-choices">
                <label class="jf-choice"><input type="radio" name="visibility" value="hidden" ${p.visibility !== "public" ? "checked" : ""}><span>${bi(T.visHidden)}</span></label>
                <label class="jf-choice"><input type="radio" name="visibility" value="public" ${p.visibility === "public" ? "checked" : ""}><span>${bi(T.visPublic)}</span></label>
              </div></fieldset>
            <label class="ma-consent jf-wide"><input type="checkbox" name="consent" ${isNew ? "" : "checked"}> <span>${bi(T.consent)}</span></label>
          </div>
        </section>
        <div class="jf-footer ma-footer">
          <button type="submit" class="btn btn-primary jf-submit">${bi(T.save)}</button>
          ${isNew ? "" : `<button type="button" class="btn btn-ghost ma-delete">${bi(T.deleteProfile)}</button>`}
          <p class="jf-send-error" aria-live="polite"></p>
        </div>
      </form>
      <div class="ma-admin"></div>`;

    const form = root.querySelector(".ma-profile");
    // field search: typing narrows the list; one match is chosen straight away
    const areaSel = form.querySelector("#pArea"), areaFind = form.querySelector(".ma-area-search");
    const areaAll = areaSel.innerHTML;
    areaFind.addEventListener("input", () => {
      const words = fold(areaFind.value).split(/\s+/).filter(Boolean), keep = areaSel.value;
      areaSel.innerHTML = areaAll;
      if (!words.length) { areaSel.value = keep; form.querySelector(".ma-area-none").hidden = true; return; }
      const hits = Object.keys(AREAS).filter((k) => words.every((w) => areaText(k).includes(w)));
      areaSel.querySelectorAll("option[value]").forEach((o) => { if (o.value && !hits.includes(o.value)) o.remove(); });
      areaSel.querySelectorAll("optgroup").forEach((g) => { if (!g.children.length) g.remove(); });
      areaSel.value = hits.length === 1 ? hits[0] : hits.includes(keep) ? keep : "";
      form.querySelector(".ma-area-none").hidden = hits.length > 0;
    });
    const otherBox = form.querySelector("#pUniOther").closest(".jf-field");
    const syncUni = () => { otherBox.hidden = form.uni_select.value !== OTHER; };
    form.uni_select.addEventListener("change", syncUni);
    syncUni();
    root.querySelector(".ma-signout").addEventListener("click", async () => { await sb.auth.signOut(); user = null; drawSignIn(""); });
    // «+ لقب آخر من هذا النوع»: shows the second box of that kind of degree
    form.querySelectorAll("[data-more]").forEach((b) => b.addEventListener("click", () => {
      const second = form.querySelectorAll(`details.ma-deg[data-level="${b.dataset.more}"]`)[1];
      if (second) { second.hidden = false; second.open = true; second.querySelector("input").focus(); }
      b.closest("p").hidden = true;
    }));
    // «+ إضافة خبرة»: shows the next empty experience row (up to 3)
    const expAdd = form.querySelector(".ma-exp-add");
    if (expAdd) expAdd.addEventListener("click", () => {
      const next = form.querySelector(".ma-exp .ma-deg[hidden]");
      if (next) { next.hidden = false; next.querySelector("input").focus(); }
      if (!form.querySelector(".ma-exp .ma-deg[hidden]")) expAdd.closest("p").remove();
    });
    // specializations to pick from (the join form's list; any other one can be typed)
    fetch("data/specializations.json").then((r) => r.json()).then((t) => {
      // the specializations of the chosen field come first
      const fill = () => {
        const a = form.field_area.value, list = a ? [...t.filter((x) => x.area === a), ...t.filter((x) => x.area !== a)] : t;
        form.querySelector("#specList").innerHTML = list.map((x) => `<option value="${esc(x.en)}">${esc(lang() === "he" ? x.he : x.ar)}</option>`).join("");
      };
      fill();
      form.field_area.addEventListener("change", fill);
    }).catch(() => {});
    keywordBox(form.querySelector(".jf-kw-wrap"), form.querySelector('input[name="interests"]'));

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
        university: form.uni_select.value === OTHER ? v("uni_other") : v("uni_select"),
        stage: v("stage"), field_area: v("field_area"), field: v("field"), interests: v("interests"), bio: v("bio"),
        linkedin: v("linkedin"), website: v("website"), scholar: v("scholar"), cv: v("cv"), contact_email: v("contact_email"), phone: v("phone"),
        degree_ba: "", degree_ma: "", degree_phd: "", ...collect(form), hidden_links: LINKS.filter((k) => !form[`show_${k}`].checked),
        photo_url: photoBlob ? form.querySelector("img.ma-photo").src : p.photo_url,
      };
      aside.innerHTML = `<h3 class="ma-preview-title">${bi(T.previewTitle)}</h3><div class="md-detail ma-preview-card" inert>${profileBody(cur)}</div>`;
      // how complete the profile is, and the next thing worth adding
      const steps = [
        [!!cur.photo_url, T.tipPhoto],
        [!!(v("first_ar") && v("last_ar") && v("first_en") && v("last_en")), T.tipNames],
        [!!(cur.university && cur.stage && cur.field_area && cur.field), T.tipStudy],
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
          university: form.uni_select.value === OTHER ? val("uni_other") : val("uni_select"),
          stage: val("stage"), field_area: val("field_area"), field: val("field"), interests: val("interests"), bio: val("bio"),
          linkedin: val("linkedin"), website: val("website"), scholar: val("scholar"), contact_email: val("contact_email"),
          cv: val("cv"), hidden_links: LINKS.filter((k) => !form[`show_${k}`].checked),
          degree_ba: ((d) => (d ? [d.institution, d.field].filter(Boolean).join(", ").slice(0, 160) || null : null))(degrees.find((d) => d.level === "ba")),
          // (the older one-line fields keep "institution، field", for anything that still reads them)
          degree_ma: ((d) => (d ? [d.institution, d.field].filter(Boolean).join("، ").slice(0, 160) || null : null))(degrees.find((d) => d.level === "ma")),
          degree_phd: ((d) => (d ? [d.institution, d.field].filter(Boolean).join("، ").slice(0, 160) || null : null))(degrees.find((d) => d.level === "phd")),
          degrees: degrees.length ? degrees : null, experience: experience.length ? experience : null,
          phone: val("phone"), instagram: null, // (Instagram is no longer on the profile: an old one is cleared)
          visibility: form.visibility.value, photo_url,
        };
        let { data, error } = await sb.from("profiles").upsert(row).select().single();
        // the new columns not added in the database yet (2026-12-profile-extras.sql): save the rest
        if (error && /degrees|experience|first_|last_|hidden_links/.test(error.message || "") && /column/i.test(error.message || "")) {
          ["degrees", "experience", "first_ar", "last_ar", "first_en", "last_en", "hidden_links"].forEach((k) => delete row[k]); // (2026-12-profile-details.sql not run yet)
          ({ data, error } = await sb.from("profiles").upsert(row).select().single());
        }
        if (error && /cv|degree_|phone|instagram|field_area/.test(error.message || "") && /column/i.test(error.message || "")) {
          ["cv", "degree_ba", "degree_ma", "degree_phd", "phone", "instagram", "field_area"].forEach((k) => delete row[k]);
          ({ data, error } = await sb.from("profiles").upsert(row).select().single());
        }
        if (error) throw error;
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

    const del = form.querySelector(".ma-delete");
    if (del) del.addEventListener("click", async () => {
      if (!confirm(L(T.confirmDelete))) return;
      await sb.storage.from("avatars").remove([`${user.id}/avatar.jpg`]);
      const { error } = await sb.from("profiles").delete().eq("id", user.id);
      if (error) { form.querySelector(".jf-send-error").textContent = L(T.errGeneric); return; }
      drawProfileForm(null);
      root.querySelector(".jf-send-error").textContent = L(T.deleted);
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

  // ======================================================================
  // Admin: all profiles in one table (search, filter, edit, approve, delete, export)
  // ======================================================================
  let all = null;
  let emails = {};
  async function loadAdmin() {
    if (!user) { root.innerHTML = `<p class="lead">${bi(T.admSignIn)}</p><a class="btn btn-primary" href="account.html${preview ? "?preview=1" : ""}">${bi(T.myAccount)}</a>`; return; }
    root.innerHTML = `<p class="muted">…</p>`;
    const { data: admin } = await sb.rpc("is_admin");
    if (!admin) { root.innerHTML = `<p class="lead">${bi(T.admOnly)}</p>`; return; }
    const [{ data, error }, em] = await Promise.all([
      sb.from("profiles").select("*").order("created_at", { ascending: false }),
      sb.rpc("admin_member_emails"), // optional (supabase/admin-emails.sql); without it the email column stays empty
    ]);
    if (error) { root.innerHTML = `<p class="lead">${bi(T.errGeneric)}</p>`; return; }
    all = data || [];
    emails = Object.fromEntries((em.data || []).map((r) => [r.id, r.email]));
    root.innerHTML = `
      <div class="md-toolbar">
        <input type="search" class="md-search" data-ph-ar="${esc(T.admSearch.ar)}" data-ph-en="${esc(T.admSearch.en)}" placeholder="${esc(L(T.admSearch))}">
        <select class="ad-status"></select>
        <select class="md-uni"></select>
        <select class="md-stage"></select>
        <button type="button" class="btn btn-primary btn-small ad-export">${bi(T.exportCsv)}</button>
      </div>
      <p class="md-count muted"></p>
      <div class="ad-table-wrap"><table class="ad-table">
        <thead><tr><th>${bi(T.colName)}</th><th>${bi(T.colEmail)}</th><th>${bi(T.university)}</th><th>${bi(T.stage)}</th><th>${bi(T.colStatus)}</th><th>${bi(T.colJoined)}</th><th></th></tr></thead>
        <tbody></tbody>
      </table></div>`;
    root.querySelectorAll(".md-search, .ad-status, .md-uni, .md-stage").forEach((el) => el.addEventListener(el.tagName === "INPUT" ? "input" : "change", drawAdminTable));
    root.querySelector(".ad-export").addEventListener("click", exportCsv);
    root.querySelector("tbody").addEventListener("click", onAdminAction);
    drawAdminTable();
  }

  function adminFiltered() {
    const q = root.querySelector(".md-search").value.trim().toLowerCase();
    const st = root.querySelector(".ad-status").value, uni = root.querySelector(".md-uni").value, stage = root.querySelector(".md-stage").value;
    return all.filter((p) =>
      (!st || (st === "approved") === p.approved) && (!uni || p.university === uni) && (!stage || p.stage === stage) &&
      (!q || [p.name_ar, p.name_en, emails[p.id], p.contact_email, p.field, p.interests, p.university].join(" ").toLowerCase().includes(q)));
  }

  function drawAdminTable() {
    if (!all) return;
    const keep = (sel, html) => { const el = root.querySelector(sel), v = el.value; el.innerHTML = html; el.value = v; };
    keep(".ad-status", `<option value="">${esc(L(T.allStatus))}</option><option value="approved">${esc(L(T.stApproved))}</option><option value="pending">${esc(L(T.stPending))}</option>`);
    keep(".md-uni", `<option value="">${esc(L(T.allUnis))}</option>` + [...new Set(all.map((p) => p.university).filter(Boolean))].sort().map((u) => `<option>${esc(u)}</option>`).join(""));
    keep(".md-stage", `<option value="">${esc(L(T.allStages))}</option>` + Object.keys(STAGES).map((k) => `<option value="${k}">${esc(L(STAGES[k]))}</option>`).join(""));
    const list = adminFiltered();
    root.querySelector(".md-count").textContent = `${list.length} / ${all.length}`;
    const date = (d) => new Date(d).toLocaleDateString({ ar: "ar-PS-u-nu-latn", en: "en-GB", he: "he-IL" }[lang()], { year: "numeric", month: "short", day: "numeric" });
    root.querySelector("tbody").innerHTML = list.length ? list.map((p) => `
      <tr data-id="${p.id}">
        <td><span class="ad-person">${avatar(p, "ma-pending-photo")}<span><strong>${esc(name(p))}</strong>${p.field ? `<small class="muted">${esc(p.field)}</small>` : ""}</span></span></td>
        <td dir="ltr" class="ad-email">${esc(emails[p.id] || "")}</td>
        <td>${esc(p.university || "")}</td>
        <td>${esc(stageLabel(p.stage))}</td>
        <td><span class="ad-badge ${p.approved ? "is-ok" : ""}">${esc(L(p.approved ? T.stApproved : T.stPending))}</span></td>
        <td class="ad-date">${esc(date(p.created_at))}</td>
        <td><span class="ad-actions">
          <button type="button" class="btn btn-ghost btn-small" data-act="edit">${esc(L(T.edit))}</button>
          <button type="button" class="btn ${p.approved ? "btn-ghost" : "btn-primary"} btn-small" data-act="toggle">${esc(L(p.approved ? T.hide : T.approve))}</button>
          <button type="button" class="btn btn-ghost btn-small ad-danger" data-act="delete">${esc(L(T.reject))}</button>
        </span></td>
      </tr>`).join("") : `<tr><td colspan="7" class="muted">${esc(L(all.length ? T.none : T.adminNone))}</td></tr>`;
  }

  async function onAdminAction(e) {
    const btn = e.target.closest("button[data-act]");
    if (!btn) return;
    const p = all.find((x) => x.id === btn.closest("tr").dataset.id);
    if (btn.dataset.act === "edit") return openAdminEdit(p);
    btn.disabled = true;
    if (btn.dataset.act === "toggle") {
      const { data, error } = await sb.from("profiles").update({ approved: !p.approved }).eq("id", p.id).select().single();
      if (!error) Object.assign(p, data);
    } else if (btn.dataset.act === "delete") {
      if (!confirm(`${L(T.confirmDeleteOther)}\n${name(p)}`)) { btn.disabled = false; return; }
      await sb.storage.from("avatars").remove([`${p.id}/avatar.jpg`]);
      const { error } = await sb.from("profiles").delete().eq("id", p.id);
      if (!error) all = all.filter((x) => x.id !== p.id);
    }
    drawAdminTable();
  }

  function openAdminEdit(p) {
    const input = (n, label, attrs = "") => `<div class="jf-field"><label class="jf-label" for="ad_${n}">${bi(label)}</label><input id="ad_${n}" name="${n}" ${attrs} value="${esc(p[n])}"><p class="jf-error"></p></div>`;
    dlg.innerHTML = `
      <button type="button" class="md-close" aria-label="×">×</button>
      <form class="jf ad-edit" novalidate>
        <h2>${esc(name(p))}</h2>
        ${emails[p.id] ? `<p class="muted" dir="ltr">${esc(emails[p.id])}</p>` : ""}
        <div class="ad-edit-photo">${avatar(p, "ma-pending-photo")}${p.photo_url ? `<label class="ma-consent"><input type="checkbox" name="remove_photo"> <span>${bi(T.removePhoto)}</span></label>` : ""}</div>
        ${input("name_ar", T.nameAr, 'required maxlength="80"')}
        ${input("name_en", T.nameEn, 'maxlength="80" dir="ltr"')}
        ${input("university", T.university, 'maxlength="120"')}
        <div class="jf-field"><label class="jf-label" for="ad_stage">${bi(T.stage)}</label><select id="ad_stage" name="stage"><option value=""></option>${Object.keys(STAGES).map((k) => `<option value="${k}" ${p.stage === k ? "selected" : ""}>${esc(L(STAGES[k]))}</option>`).join("")}</select></div>
        ${input("field", T.field, 'maxlength="120"')}
        ${input("interests", T.interests, 'maxlength="300" dir="ltr"')}
        <div class="jf-field"><label class="jf-label" for="ad_bio">${bi(T.bio)}</label><textarea id="ad_bio" name="bio" rows="3" maxlength="600" dir="ltr">${esc(p.bio)}</textarea></div>
        ${input("linkedin", T.linkedin, 'maxlength="300" dir="ltr"')}
        ${input("website", T.website, 'maxlength="300" dir="ltr"')}
        ${input("scholar", T.scholar, 'maxlength="300" dir="ltr"')}
        ${input("contact_email", T.contactEmail, 'type="email" maxlength="200" dir="ltr"')}
        <div class="jf-field"><label class="jf-label" for="ad_vis">${bi(T.visibility)}</label><select id="ad_vis" name="visibility"><option value="hidden" ${p.visibility !== "public" ? "selected" : ""}>${esc(L(T.visHidden))}</option><option value="public" ${p.visibility === "public" ? "selected" : ""}>${esc(L(T.visPublic))}</option></select></div>
        <label class="ma-consent"><input type="checkbox" name="approved" ${p.approved ? "checked" : ""}> <span>${bi(T.published)}</span></label>
        <div class="ma-footer jf-footer">
          <button type="submit" class="btn btn-primary jf-submit">${bi(T.save)}</button>
          <button type="button" class="btn btn-ghost md-close-btn">${bi(T.cancel)}</button>
          <p class="jf-send-error" aria-live="polite"></p>
        </div>
      </form>`;
    const form = dlg.querySelector("form");
    form.querySelector(".md-close-btn").addEventListener("click", () => dlg.close());
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const msg = form.querySelector(".jf-send-error");
      if (!form.name_ar.value.trim()) { form.name_ar.closest(".jf-field").classList.add("has-error"); form.name_ar.closest(".jf-field").querySelector(".jf-error").textContent = L(T.required); return; }
      const btn = form.querySelector(".jf-submit");
      btn.disabled = true; btn.innerHTML = bi(T.saving);
      const val = (n) => (form[n].value || "").trim() || null;
      const row = {
        name_ar: val("name_ar"), name_en: val("name_en"), university: val("university"), stage: val("stage"),
        field: val("field"), interests: val("interests"), bio: val("bio"), linkedin: val("linkedin"),
        website: val("website"), scholar: val("scholar"), contact_email: val("contact_email"), visibility: form.visibility.value,
        approved: form.approved.checked,
      };
      if (form.remove_photo && form.remove_photo.checked) {
        await sb.storage.from("avatars").remove([`${p.id}/avatar.jpg`]);
        row.photo_url = null;
      }
      const { data, error } = await sb.from("profiles").update(row).eq("id", p.id).select().single();
      if (error) { btn.disabled = false; btn.innerHTML = bi(T.save); msg.textContent = `${L(T.errGeneric)} (${error.message})`; return; }
      Object.assign(p, data);
      dlg.close();
      drawAdminTable();
    });
    dlg.showModal();
  }

  // CSV that opens correctly in Excel (UTF-8 mark for Arabic; cells starting with = + - @ are neutralised)
  function exportCsv() {
    const cols = [
      ["name_ar", "Name (Arabic)"], ["name_en", "Name (English)"], ["email", "Sign-in email"], ["contact_email", "Contact email"],
      ["university", "University"], ["stage", "Stage"], ["field", "Field"], ["interests", "Interests"], ["bio", "Bio"],
      ["linkedin", "LinkedIn"], ["website", "Website"], ["scholar", "Google Scholar"], ["visibility", "Visibility"], ["approved", "Approved"], ["created_at", "Joined"],
    ];
    const cell = (v) => {
      let s = v == null ? "" : String(v);
      if (/^[=+\-@]/.test(s)) s = "'" + s;
      return `"${s.replace(/"/g, '""')}"`;
    };
    const rows = adminFiltered().map((p) => cols.map(([k]) =>
      cell(k === "email" ? emails[p.id] : k === "stage" ? (STAGES[p.stage] ? STAGES[p.stage].en : p.stage) : k === "approved" ? (p.approved ? "yes" : "no") : k === "created_at" ? (p.created_at || "").slice(0, 10) : p[k])).join(","));
    const csv = "\ufeff" + [cols.map(([, h]) => cell(h)).join(","), ...rows].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `sanad-members-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  sb.auth.onAuthStateChange((event, sess) => {
    if (mode === "admin" && event === "SIGNED_IN" && sess && !user) { user = sess.user; loadAdmin(); }
    if (mode === "account" && event === "SIGNED_IN" && sess && (!user || user.id !== sess.user.id)) { user = sess.user; loadAccount(); }
  });
  if (mode === "account") loadAccount();
  else if (mode === "admin") loadAdmin();
  else loadDirectory();
})();
