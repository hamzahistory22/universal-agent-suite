# INSTALL_FOR_AGENT — دليل الوكيل لتثبيت Probact برابط واحد

> **للبشر:** انسخ سطر الأوامر أدناه، الصق رابط الريبو مكانه، وأرسله لأي Agent — هو ينفّذ الخطوات بنفسه.

## الصق هذا النص للـAgent (عربي)

```
ثبّت حزمة Probact Suite من هذا الرابط: <ضع رابط الريبو هنا>
الخطوات حرفيًا: (1) حمّل الريبو (git clone إن توفّر git، وإلا نزّل ZIP وفكّه). (2) من داخل مجلد probact شغّل: powershell -ExecutionPolicy Bypass -File .\install.ps1  (3) تحقق أن المخرجات فيها حرفيًا: PROBACT_INSTALL_OK  (4) اسألني مرة واحدة: هل تفعّل Token Manager الآن أم تبقيه auto؟ — الافتراضي auto ولا تعيد السؤال. إن اخترت وضعًا، اطلب مني كتابته بعد إعادة التشغيل: /token <الوضع>. (5) بعد إعادة تشغيل OpenCode تحقق من أدوات probact_status و token_status وأظهر لي النتيجة. لا تدّعِ نجاحًا بدون سطر PROBACT_INSTALL_OK.
```

## Paste this to an agent (English)

```
Install the Probact Suite from this repo link: <paste repo link here>
Literal steps: (1) download the repo (git clone if git exists, else ZIP + extract). (2) from inside the probact folder run: powershell -ExecutionPolicy Bypass -File .\install.ps1  (3) verify output contains literally: PROBACT_INSTALL_OK  (4) ask me ONCE: enable Token Manager now or keep auto? Default: auto, never ask again. If I pick a mode, tell me to type it after restart: /token <mode>. (5) after restarting OpenCode, verify via probact_status and token_status tools and show me the result. Never claim success without the PROBACT_INSTALL_OK line.
```

## وصفة التنفيذ (للـAgent المنفِّذ)

1. **الحصول على الملفات:** `git clone <repo-url> probact` — عند غياب git نزّل أرشيف ZIP من صفحة الريبو وفكّه.
2. **فك الحجب + التشغيل مرة واحدة:**
   ```powershell
   Unblock-File .\install.ps1
   powershell -ExecutionPolicy Bypass -File .\install.ps1
   ```
   المثبّت ينسخ مجلدات `plugins\` إلى `~/.config/opencode/plugins\` مع نسخة احتياطية مؤرّخة من أي مجلد موجود مسبقًا، ويحترم `config.json` في جذر الريبو (`false` = تخطّي نسخ ذلك البلاغن؛ `probact-guard` يُثبّت دائمًا).
3. **التحقق الحرفي من النجاح:** ابحث في المخرجات عن السطر:
   `PROBACT_INSTALL_OK plugins=<N> receipt=<path>` (N = عدد البلاغنات المثبّتة بعد تطبيق `config.json` — الافتراضي 11) — بدونه التثبيت فاشل مهما قال أي ملخّص.
4. **سؤال التثبيت الوحيد (Token Manager):** اسأل المستخدم مرة واحدة فقط: «هل تفعّل Token Manager الآن؟ (auto افتراضي / mega / medium / small / off)». الافتراضي **auto**، ولا تُعد السؤال مرة أخرى بعد اختيار المستخدم. إن اختار وضعًا، أخبره أن يكتبه بعد إعادة التشغيل `/token <mode>` (الأمر يعمل داخل جلسة OpenCode والوضع اليدوي يستمر 30 دقيقة).
5. **بعد إعادة تشغيل OpenCode كاملة:** استدعِ أدوات `probact_status` و `token_status` و `suite_status` وأظهر ناتجها. ملفات الحالة: `~/.config/opencode/self-improve/.probact-guard-status.json` و `.token-manager-status.json` و `.smart-orchestrator-status.json` يجب أن تُظهر `loaded: true`.
6. **أكواد الخروج:** `0` = نجاح (مع سطر `PROBACT_INSTALL_OK`). أي كود آخر = اعرض سطر الخطأ حرفيًا للمستخدم ولا تدّعِ النجاح.
7. **الاسترجاع (Rollback):** الإيصال `~/.config/opencode/self-improve/.probact-install-receipt.json` فيه مسار النسخة الاحتياطية `backup-before-probact-<stamp>` — انسخه فوق البلاغنات للرجوع.

## تنبيه أمان

«الصق رابطًا فيُشغَّل كود عن بُعد» سلاح ذو حدين: لا تنفّذ إلا من روابط تثق بها. `install.ps1` قصير (~35 سطر) — اقرأه قبل التشغيل إن أردت التأكد.
