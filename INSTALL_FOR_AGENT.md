# INSTALL_FOR_AGENT — دليل الوكيل لتثبيت Probact برابط واحد

> **For the executing agent:** read `manifest.json` first (it is the machine-readable source of truth), enable `plugin-router` first (it ships enabled in `config.json`), and **ignore `assets/`** (README images only, not needed for install). Never claim success without the literal `PROBACT_INSTALL_OK` line.

## الصق هذا النص للـAgent (عربي)

```
ثبّت حزمة Probact Suite من هذا الرابط: <ضع رابط الريبو هنا>
الخطوات حرفيًا: (0) اقرأ manifest.json أولًا (15 بلاغن) وتجاهل مجلد assets/. (1) حمّل الريبو (git clone إن توفّر git، وإلا نزّل ZIP وفكّه). (2) من داخل مجلد probact شغّل المثبّت:
- ويندوز: powershell -ExecutionPolicy Bypass -File .\install.ps1
- ماك/لينكس: sh ./install.sh
(المثبّت ينسخ plugin-router مفعّلًا مع الحزمة، ويختم manifest.json إلى ~/.config/opencode/self-improve/probact-manifest.json وconfig.json إلى probact-suite-config.json). (3) تحقق أن المخرجات فيها حرفيًا: PROBACT_INSTALL_OK plugins=15  (4) اسألني مرة واحدة: هل تفعّل Token Manager الآن أم تبقيه auto؟ — الافتراضي auto ولا تعيد السؤال. إن اخترت وضعًا، اطلب مني كتابته بعد إعادة التشغيل: /token <الوضع>. (5) بعد إعادة تشغيل OpenCode تحقق من أدوات plugin_router (action=status) و probact_status و token_status و suite_status وأظهر لي النتيجة. لا تدّعِ نجاحًا بدون سطر PROBACT_INSTALL_OK.
```

## Paste this to an agent (English)

```
Install the Probact Suite from this repo link: <paste repo link here>
Literal steps: (0) read manifest.json first (15 plugins) and ignore the assets/ folder. (1) download the repo (git clone if git exists, else ZIP + extract). (2) from inside the probact folder run the installer:
- Windows: powershell -ExecutionPolicy Bypass -File .\install.ps1
- macOS/Linux: sh ./install.sh
(The installer copies plugin-router enabled with the suite and stamps manifest.json to ~/.config/opencode/self-improve/probact-manifest.json and config.json to probact-suite-config.json). (3) verify output contains literally: PROBACT_INSTALL_OK plugins=15  (4) ask me ONCE: enable Token Manager now or keep auto? Default: auto, never ask again. If I pick a mode, tell me to type it after restart: /token <mode>. (5) after restarting OpenCode, verify via plugin_router (action=status), probact_status, token_status and suite_status tools and show me the result. Never claim success without the PROBACT_INSTALL_OK line.
```

## وصفة التنفيذ (للـAgent المنفِّذ)

1. **اقرأ المانيفست أولًا:** `manifest.json` (`schema: probact.manifest.v1`) يحوي أسماء البلاغنات الـ15، مساراتها، أدواتها، أوامرها، triggers، الاعتماديات، التعارضات، وقواعد `router` (الحد الأقصى on-demand = 3، `probact-guard` دائم). `plugin-router` مفعّل في `config.json` ويُنسخ مع الحزمة — لا تحتاج خطوة إضافية. **تجاهل `assets/`** (صور README فقط).
2. **الحصول على الملفات:** `git clone <repo-url> probact` — عند غياب git نزّل أرشيف ZIP من صفحة الريبو وفكّه.
3. **التشغيل مرة واحدة:**
   - Windows:
     ```powershell
     Unblock-File .\install.ps1
     powershell -ExecutionPolicy Bypass -File .\install.ps1
     ```
   - macOS/Linux:
     ```sh
     sh ./install.sh
     ```
   المثبّت ينسخ مجلدات `plugins/` إلى `~/.config/opencode/plugins/` مع نسخة احتياطية مؤرّخة من أي مجلد موجود مسبقًا، ويحترم `config.json` في جذر الريبو (`false` = تخطّي نسخ ذلك البلاغن؛ `probact-guard` يُثبّت دائمًا)، وينسخ `manifest.json` → `~/.config/opencode/self-improve/probact-manifest.json` و`config.json` → `~/.config/opencode/self-improve/probact-suite-config.json`.
4. **التحقق الحرفي من النجاح:** ابحث في المخرجات عن السطر:
   `PROBACT_INSTALL_OK plugins=<N> receipt=<path>` (N = عدد البلاغنات المثبّتة بعد تطبيق `config.json` — الافتراضي 15) — بدونه التثبيت فاشل مهما قال أي ملخّص.
5. **سؤال التثبيت الوحيد (Token Manager):** اسأل المستخدم مرة واحدة فقط: «هل تفعّل Token Manager الآن؟ (auto افتراضي / mega / medium / small / off)». الافتراضي **auto**، ولا تُعد السؤال مرة أخرى. إن اختار وضعًا، أخبره أن يكتبه بعد إعادة التشغيل `/token <mode>` (الوضع اليدوي يستمر 30 دقيقة).
6. **بعد إعادة تشغيل OpenCode كاملة:** استدعِ `plugin_router` (`action: "status"`)، و`probact_status`، و`token_status`، و`suite_status` وأظهر نواتجها. ملفات الحالة في `~/.config/opencode/self-improve/`: `.plugin-router-status.json` و`.probact-guard-status.json` و`.token-manager-status.json` و`.smart-orchestrator-status.json` وغيرها يجب أن تُظهر `loaded: true`. تأكد أن `plugin-router` نشط (أول عنصر في `config.json` وأول تقرير في `suite_status`).
7. **أكواد الخروج:** `0` = نجاح (مع سطر `PROBACT_INSTALL_OK`). أي كود آخر = اعرض سطر الخطأ حرفيًا للمستخدم ولا تدّعِ النجاح.
8. **الاسترجاع (Rollback):** الإيصال `~/.config/opencode/self-improve/.probact-install-receipt.json` فيه مسار النسخة الاحتياطية `backup-before-probact-<stamp>` — انسخه فوق البلاغنات للرجوع.
9. **تحقق من المصدر (اختياري للمطوّر):** من مجلد الريبو `npm ci && npm run check` يشغّل `tsc --noEmit` ثم اختبار الدخان (44 فحصًا: تحميل 15 بلاغن + قرارات الراوتر + الحارس + مدير التوكنات + لوحة الحزمة + فحوص الاعتماديات).

## تنبيه أمان

«الصق رابطًا فيُشغَّل كود عن بُعد» سلاح ذو حدين: لا تنفّذ إلا من روابط تثق بها. `install.ps1` و`install.sh` قصيران وقابلان للقراءة — اقرأهما قبل التشغيل إن أردت التأكد.
