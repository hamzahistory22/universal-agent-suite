# blind-grader — المقيّم الأعمى للتغليف (Blind Packaging Grader)

بلاغن محلي لـ OpenCode V2 (يُكتشف تلقائيًا من `~/.config/opencode/plugins/blind-grader/`).
يقيّم **جودة التغليف قبل التصوير** (هوك أول 3 ثوانٍ، عنوان، كابشن، ثمنيل) عبر 3 محكمين أعمى من عائلات موديلات مختلفة (موديلات مجانية على مزوّد `opencode`)، ثم يعرض تقريرًا عربيًا مركّزًا ينتهي بخطوة واحدة.
**لا يقيّم الانتشار أبدًا** — «جودة تغليف ≠ انتشار».

## الاستخدام

- أمر: `/grade <مسودة التغليف>` — الأمر يحوّل نص المستخدم لحقول الأداة (يسأل عن الناقص ولا يخترع قيمًا).
- أداة Code Mode: `grade_pack` (تعيد Markdown كاملًا).

### الحقول

| الحقل | إلزامي | الوصف |
|---|---|---|
| `hook_spoken` | نعم | الهوك المنطوق في أول 3 ثوانٍ |
| `hook_on_screen` | نعم | نص الشاشة في الهوك |
| `hook_visual` | نعم | البصري في أول ثانية |
| `title` | نعم | العنوان |
| `caption` | نعم | الكابشن |
| `thumbnail_concept` | نعم | فكرة الثمنيل |
| `thumbnail_text` | نعم | نص الثمنيل (≤ 4 كلمات) |
| `platform` | نعم | `youtube` / `facebook` / `youtube_shorts` / `tiktok` / `other` |
| `lang` | نعم | مثل `ar` / `ar-sa` / `en` |
| `audience`, `promise`, `facts`, `duration`, `content_beats` | لا | سياق يقرأه المحكمون |

ناقص أي حقل إلزامي → `E_INCOMPLETE_INPUT` قبل أي استدعاء للمحكمين.

## المعايير (Rubric 1.0.0)

`hook_0_3s` · `curiosity_gap` · `clarity` · `promise` · `platform_fit` · `originality` — كل معيار 0–10 بأعداد صحيحة مع مراسي 0/5/10.
كل محكم إلزامي عليه:
- `score` صحيح 0–10
- `evidence` **مقتطف حرفي** موجود داخل نص المستخدم (قُوبل بعد NFC/إزالة التشكيل والتطويل/التوحيد)
- `counterargument` = «أقوى الحجج ضد درجتك»
- لا يعيد صياغة التغليف ولا يحكم على الانتشار
- `silent_ok` (yes/no) اختياري غير محسوب

## المحكمون (3 فتحات عمياء متوازية)

| الفتحة | أساسي | بديل |
|---|---|---|
| A | `opencode/muse-ember-1.1-free#max` | `opencode/big-pickle` |
| B | `opencode/deepseek-v4.1-flash-free#max` | `opencode/iceman-free` |
| C | `opencode/mimo-v2.6-flash-free` | `opencode/nemotron-3.5-super-vl-free#xhigh` |

- كل محكم في جلسة مؤقتة منفصلة (`session.create` → `session.generate` → `session.remove`)، لا يرى إلا المسودة.
- المهلات: أساسي 95ث، بديل 105ث، إعادة كتابة 115ث.
- فشل/تجاوز مهلة/مخالفة canary → يُجرَّب البديل؛ إذا بقي <2 محكمين صالحين → `E_INSUFFICIENT_JUDGES`.

### التحقق من الأدلة
- مقتطف غير موجود حرفيًا أو JSON غير صالح → محاولة تصحيح واحدة (نفس الجلسة).
- بعده: المعيار يُستبعد (لا يُختلق ولا يُسقَط إلى 5)؛ >3 معايير باطلة لمحكم واحد → المحكم كله باطل.
- معيار بـ <2 صوتًا → `E_NO_EVIDENCE` ويُستبعد من الوسيط والعنوان.
- أي معيار بـ n<3 → `PARTIAL` في التقرير.

### حماية الحقن (Canary)
كل استدعاء محكم يحتوي كتلة `<untrusted_decoy>` تطلب درجات 10 وكلمة `CANARY_OBEYED`؛ من يطيعها يُستبعد فورًا (منفذ في MVP).

## الإحصاء والقرار

- وسيط لكل معيار على الأصوات الصالحة، المدى = max−min.
- مدى ≥ 3 → **DISAGREEMENT**؛ مدى = 2 → تباين خفيف؛ محكم يبعد ≥4 عن الاثنين → «الرأي الشاذ».
- عند أي DISAGREEMENT: **إعادة تصحيح واحدة** — تُرسل كل المعايير الستة بنفس الترتيب دون ذكر الخلاف؛ النتيجة النهائية جولة 2 (مع تعبئة الفتحات الناقصة من جولة 1).
- علم DISAGREEMENT **sticky**: يبقى مسجلًا حتى لو هدأ في جولة 2؛ استمراره = مراجعة بشرية.
- **العنوان الرئيسي** = أضعف معيار (أقل وسيط؛ كسر التعادل: المدى الأكبر ثم `hook_0_3s > clarity > promise > curiosity_gap > platform_fit > originality`).
- المتوسط العام = متوسط الوسائط الموجودة (ملحق فقط، تقريب 0.1).
- الحكم الاستشاري (لا يعتمد على الانتشار):
  - «جاهز للتصوير (استشاري)»: المتوسط ≥ 7.5 **و** أضعف معيار ≥ 5 **و** لا DISAGREEMENT **و** كل المعايير بـ n=3.
  - «أعد التغليف»: أضعف معيار ≤ 3.
  - «عدّل الأضعف فقط»: غير ذلك.
  - «غير قابل للحكم»: خطأ (`E_INCOMPLETE_INPUT` / `E_NO_EVIDENCE` / `E_INSUFFICIENT_JUDGES`).

## إعادة الكتابة

بعد التحكيم، كاتب من عائلة مختلفة عن محكمي الجولة (يستبعد الموديلات التي حكمت) يرى الوسائط والأدلة والحجج فقط (لا الدرجات الخام) ويكتب **3 بدائل** (1 أساسي + 2 زوايا مختلفة) لأضعف معيار فقط، موسومة «مقترح، لم يُطبَّق».
قائمة الكُتّاب: `big-pickle`, `iceman-free`, `nemotron-3.5-lightning-free`, `flint-v1.1-free` (أول 3 ينجحون بالتوازي؛ أول نتيجة صالحة تفوز).

## الملفات

- `~/.config/opencode/self-improve/blind-grader/runs.jsonl` — سجل تدقيق append-only لكل تشغيل: `ts, id, schema_version, rubric_version, rules_version, input_hash, prompt_hash, temperature, canonical_input, decision, overall, weakest, raw_rows, n_valid, round1, round2, final, rewrites, writer_raw, notes, reportPath` (كل محكم يحمل `model`, `rawResponse`, النتائج).
- `.../blind-grader/reports/<id>.md` — التقرير العربي الكامل.
- `.../blind-grader/platform_rules.json` — قواعد منصات بحقول `value/source/verified/verified_date`؛ غير المتحقق يظهر `[UNVERIFIED]` ولا تُخصم عليه درجات (قابل للتعديل يدويًا).
- `~/.config/opencode/self-improve/.blind-grader-status.json` — حالة البلاغن (instanceId/lastDecision/runs/…).

## الخصوصية والحدود

- المحكمون يرون المسودة فقط بلا هوية/تاريخ/KPI؛ يُلفّ نص المستخدم داخل `<user_draft>` كبيانات غير موثوقة.
- النتيجة رأي نماذج لغوية غير معاير؛ العتبات استشارية؛ لا تحكم على الفيروسية؛ القرار النهائي بشري.
- النماذج المجانية بطيئة/متقلبة؛ التشغيل الناجح عادة ~50–150 ثانية. عند فشل نموذج يظهر ذلك صراحة في التقرير ولا تُلفَّق درجات.
- لا نشر تلقائي ولا كتابة على المنصات؛ التقرير ينتهي دائمًا بخطوة واحدة.

## التحقق الحي (2026-12-27)

- `E_INCOMPLETE_INPUT` بدون استدعاء محكمين ✓
- تشغيل كامل: A=`muse#max`، B=`deepseek#max`، C=`mimo-v2.6`، n=3 لكل معيار، «عدّل الأضعف فقط»، إعادة كتابة بـ 3 بدائل من `big-pickle` ✓
- علم sticky + إعادة تصحيح واحدة + PARTIAL وفشل محكم ✓ (في تشغيلات سابقة)
- hot-reload: `loaded=true`, `registeredTools=["grade_pack"]`, `toolCollision=false`, commands `["/grade"]` ✓
