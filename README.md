# Probact Suite — دليل الـAI الكامل (Beta v0.10)

> هذا الملف موجّه **للوكلاء الذكاء الاصطناعي (AI agents)** أولًا ثم للبشر. إن كنت Agent: اقرأ §0 ثم نفّذ §3 حرفيًا، واسأل سؤال §4 مرة واحدة، وتحقق بـ §6 قبل أي ادعاء نجاح.

## §0 — اقرأ أولًا (60 ثانية)

- **ما هذا؟** حزمة 10 بلاغنات محلية لـ OpenCode تعمل معًا (تعلم من الأخطاء، تحقق من الحقائق، شخصية، محتوى، عصف أفكار، مكافآت، تقييم تغليف، حارس تركيز، حارس لايسن، مدير توكن) — كلها مشوّشة ومحمية ببوابة توقيع رقمي.
- **أهم قاعدة للـAgent المنفِّذ:** لا تدّعِ «تم التثبيت» إلا بعد رؤية السطر الحرفي `PROBACT_INSTALL_OK` وبعد قراءة ملفي الحالة (`loaded: true`).
- **الترخيص:** مجاني سنة كاملة في Beta (توكن مدمج حتى 2027-12-27) — لا حاجة لأي مفتاح الآن. بعد السنة: مفتاح `PB1.…` يُحفظ في `~/.config/opencode/probact.license`.
- **الرفع على GitHub** (للمالك): انظر `UPLOAD.md`. **التثبيت برابط واحد بواسطة Agent:** انظر `INSTALL_FOR_AGENT.md`.

## §1 — المحتويات (10 بلاغنات)

| # | البلاغن | ماذا يفعل | أوامر/أدوات |
|---|---------|-----------|-------------|
| 1 | `self-evolve` | يتعلم من الأخطاء: دروس وقواعد تُحقن قبل التنفيذ | `learn`, `recall`, `rule`, `train_stats` · `/learn` `/debrief` |
| 2 | `veritas` | بوابة دقة: تحقق من المسارات والنصوص قبل الادعاء | `verify` |
| 3 | `selfhood` | شخصية «شادو»: صوت وذوق وآراء صريحة | `voice` · `/voice` |
| 4 | `creator-studio` | وضع صانع محتوى (هوكات، سكربتات، تحرير) | `creator_playbook` · `/creator` |
| 5 | `super-brainstorm` | عصف أفكار بـ4 مستويات (أقصاها Swarm/Overdrive بأمر صريح) | `brainstorm` · `/brainstorm` |
| 6 | `reward-system` | مكافآت صادقة 0–10، عملات، سلسلة 🔥، محفظة | `reward`, `wallet` · `/reward` |
| 7 | `blind-grader` | مقيّم تغليف أعمى قبل التصوير (3 محكمين، جودة ≠ انتشار) | `grade_pack` · `/grade` |
| 8 | `focus-guard` | حارس تركيز: يصنّف الدور ويحقن بطاقة تحكيم قصيرة | `focus_guard_status` · `/focus` |
| 9 | `probact-guard` | حارس اللايسن + حالة الحزمة | `probact_status` · `/probact` |
| 10 | `token-manager` | عدّاد سياق ذكي بثلاثة أوضاع (mega/medium/small) | `token_status` · `/token` |

## §2 — المتطلبات

- Windows + PowerShell (التثبيت) — المثبّت الآلي `install.ps1`؛ التثبيت اليدوي ممكن على أي نظام بنسخ مجلدات `plugins\` إلى `~/.config/opencode/plugins\`.
- OpenCode (أي إصدار حديث يدعم البلاغنات المحلية) + إعادة تشغيل كاملة بعد التثبيت.
- `git` اختياري للتنزيل (وإلا: ZIP من صفحة الريبو).

## §3 — التثبيت (حرفيًا)

**أ) برابط واحد عبر Agent:** الصق أمر `INSTALL_FOR_AGENT.md` (العربي أو الإنجليزي) مع رابط الريبو لأي Agent — سينفّذ الخطوات التالية بنفسه.

**ب) يدوي:**
```powershell
git clone <repo-url> probact   # أو نزّل ZIP وفكّه
cd probact
Unblock-File .\install.ps1
powershell -ExecutionPolicy Bypass -File .\install.ps1
```
المثبّت: ينسخ المجلدات العشرة إلى `~/.config/opencode/plugins\`، يأخذ نسخة احتياطية مؤرّخة من أي مجلد موجود مسبقًا (`backup-before-probact-<stamp>`)، ويكتب إيصالًا في `~/.config/opencode/self-improve/.probact-install-receipt.json`. إعادة التشغيل آمنة (idempotent).

## §4 — سؤال التثبيت الوحيد (Token Manager)

اسأل المستخدم **مرة واحدة فقط** أثناء التثبيت، ولا تُعد السؤال أبدًا:
> «هل تفعّل Token Manager الآن؟ (auto افتراضي / mega / medium / small / off) — الافتراضي auto، وتستطيع تغييره لاحقًا بـ `/token <mode>`»

الافتراضي **auto** عند عدم الإجابة. إن اختار وضعًا: يحمل المستخدم `/token <mode>` بعد إعادة التشغيل (الأمر يعمل داخل جلسة OpenCode؛ الوضع اليدوي يسري 30 دقيقة ثم يعود auto).

## §5 — اللايسن والتفعيل

- **Beta (الآن):** مجاني سنة كاملة — التوكن المدمج `PB1.…` (عميل `BETA-PUBLIC`) صالح حتى **2027-12-27**؛ الحالة تظهر `beta-free-year` في `probact_status`.
- **بعد السنة / مفاتيح العملاء:** مفتاح موقّع Ed25519 يُحفظ في `~/.config/opencode/probact.license` أو متغير `PROBACT_LICENSE_KEY`، ثم إعادة تشغيل. انظر `licensing\README-license-ar.md`.
- بدون تفعيل صالح بعد انتهاء السنة، البلاغنات تتوقف بهدوء (عدا `probact-guard` الذي يشرح التفعيل). التفاصيل القانونية: `LICENSE`.

## §6 — التحقق (لا تدّعِ النجاح بدون هذا)

```powershell
# 1) سطر النجاح الحرفي في مخرجات install.ps1:
#    PROBACT_INSTALL_OK plugins=10 receipt=<path>
# 2) المجلدات العشرة موجودة:
Get-ChildItem "$HOME\.config\opencode\plugins" -Directory -Name |
  Where-Object { $_ -in 'self-evolve','veritas','selfhood','creator-studio','super-brainstorm','reward-system','blind-grader','focus-guard','probact-guard','token-manager' }
# 3) ملفا الحالة بعد إعادة تشغيل OpenCode (loaded يجب أن يكون true):
Get-Content "$HOME\.config\opencode\self-improve\.probact-guard-status.json"
Get-Content "$HOME\.config\opencode\self-improve\.token-manager-status.json"
```
ثم استدعِ أداتي `probact_status` و `token_status` وأظهر ناتجهما. إن غاب `probact-guard` أو `token-manager` من القائمة فالتثبيت **ناقص** — كرّر أو ارجع (§10).

## §7 — الأوامر والأدوات (مرجع سريع)

| الأمر/الأداة | من أي بلاغن | ملاحظة |
|---|---|---|
| `/probact` · `probact_status` | probact-guard | حالة اللايسن والحزمة |
| `/token` · `token_status` | token-manager | أوضاع التوكن (انظر §8) |
| `/focus` · `focus_guard_status` | focus-guard | تثبيت/إلغاء وضع الدور (افتراضيًا تلقائي) |
| `/grade` · `grade_pack` | blind-grader | تقييم تغليف قبل التصوير |
| `/brainstorm` · `brainstorm` | super-brainstorm | 4 مستويات عصف |
| `/learn` `/debrief` · `learn` `recall` `rule` `train_stats` | self-evolve | ذاكرة الدروس والقواعد |
| `/voice` · `voice` | selfhood | إضافة رأي دائم للشخصية |
| `/creator` · `creator_playbook` | creator-studio | أدلة المحتوى المنطوق |
| `/reward` · `reward` `wallet` | reward-system | التقييم الصادق والمحفظة |
| `verify` | veritas | تحقق من مسار/نص قبل الادعاء |

## §8 — أوضاع Token Manager

| الوضع | السقف (أحرف سياق) | السلوك |
|-------|--------------------|--------|
| `mega` | بلا سقف | قياس وتسجيل الذروة فقط — صامت تمامًا |
| `medium` | ‏60,000 (تحذير عند 48,000) | بطاقة تحذير قصيرة مرة لكل دور |
| `small` | ‏25,000 (تحذير عند 20,000) | بطاقة + أكبر 3 حقنات (أطوال فقط، بلا محتوى) |
| `off` | — | قياس وتسجيل فقط، صفر حقن |
| `auto` (افتراضي) | — | محادثة قصيرة → small؛ كود/محتوى/غير واضح → medium؛ الوضع اليدوي يسبق 30 دقيقة |

**مهم:** المدير **يُحذّر فقط ولا يحذف ولا يعدّل** حقن البلاغنات الأخرى (push-only بحكم التصميم). عدّاد التوكن تقدير أحرف÷4 — مؤشر اتجاه وليس فاتورة المزوّد.

## §9 — استكشاف الأخطاء

- `ExecutionPolicy` يمنع السكربت → شغّل مرة واحدة: `powershell -ExecutionPolicy Bypass -File .\install.ps1` (لا تغيّر سياسة النظام).
- السكربت «محظور» من الويب → `Unblock-File .\install.ps1` أولًا.
- البلاغن لا يظهر بعد التثبيت → أعد تشغيل OpenCode **كاملًا** (إغلاق وفتح)؛ ثم افحص ملفي الحالة §6.
- status file موجود لكن `loaded:false` → النسخة المنسوخة قديمة أو ناقصة: أعد تشغيل `install.ps1` ثم أعد التشغيل.
- لا git → نزّل ZIP من صفحة الريبو وفكّه بدل §3-أ.
- تعارض اسم أداة → البلاغن يفحص التعارض قبل التسجيل ويسجّل `toolCollision` في ملف حالته.

## §10 — الإلغاء والاسترجاع (Rollback)

الإيصال `.probact-install-receipt.json` يحفظ مسار النسخة الاحتياطية لكل مجلد استُبدل (`backup-before-probact-<stamp>\`). للرجوع: انسخ تلك المجلدات فوق `~/.config/opencode/plugins\` وأعد التشغيل. لإزالة الحزمة: احذف مجلدات البلاغنات العشرة من `plugins\` وأعد التشغيل (ملفات الحالة والأدلة في `self-improve\` تبقى غير ضارة، احذفها يدويًا إن أردت تنظيفًا كاملًا).

## §11 — الحدود الصريحة (لا تتجاوزها في أي ادعاء)

- التشويش (obfuscation) **احتكاك وليس تشفيرًا** — كود العميل قابل للنسخ تقنيًا؛ الحماية الحقيقية = توقيع Ed25519 + لايسن قانوني (`LICENSE` و`PROTECTION.md`). مفتاح التوقيع الخاص لا يُنشر أبدًا ولا يوجد في هذا الريبو.
- عدّاد التوكن = تقدير (أحرف÷4) — غير مُعايَر مقابل فاتورة أي مزوّد.
- بوابات اللايسن جهة-عميل (client-side): قابلة للتجاوز تقنيًا — قيمتها الاحتكاكية والقانونية.
- لم تُثبت تجريبيًا (A/B) فائدة سلوكية للمدير أو حارس التركيز — القياسات المسجّلة أحجام حقن وعدّادات.
- إصدار **Beta v0.10** (ليس v1) حتى اكتمال التحسينات والاختبار الحي.

## §12 — خريطة الملفات

| الملف/المجلد | الوظيفة |
|---|---|
| `README.md` | هذا الدليل (للزمن) — يُقرأ أولًا |
| `INSTALL_FOR_AGENT.md` | وصفة التثبيت برابط واحد لأي Agent + نص اللصق الجاهز |
| `UPLOAD.md` | خطوات رفع الحزمة على GitHub (للمالك) |
| `LICENSE` | اللايسن التجاري الخاص (+ بند Beta مجاني سنة) |
| `PROTECTION.md` | طبقات الحماية وحدودها الصريحة |
| `licensing\` | تعليمات التفعيل للمشتري |
| `install.ps1` | المثبّت (نسخ + احتياطي + إيصال + `PROBACT_INSTALL_OK`) |
| `plugins\` | البلاغنات العشرة المشوّشة (كل منها `index.ts` + `README.md`) |
