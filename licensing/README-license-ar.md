# التفعيل واللايسن — Probact Suite (Beta)

## النسخة الحالية: مجانية لسنة كاملة
نسخة الـBeta مفعّلة تلقائيًا بتوكن موقّع مدمج صالح حتى **2027-12-27**.
لا تحتاج تفعل أي شيء — شغّل OpenCode واستمتع.

## متى يلزم مفتاح؟
- انتهاء سنة الـBeta.
- أي استخدام تجاري/إنتاجي.
- نسخ مخصصة لمؤسستك (مفاتيح لكل عميل).

## تفعيل مفتاح (PB1.…)
اختر طريقة واحدة ثم أعد تشغيل OpenCode:

**الطريقة 1 — ملف:** احفظ التوكن كاملًا في: `~/.config/opencode/probact.license` (ويندوز: `%USERPROFILE%\.config\opencode\probact.license`)

**الطريقة 2 — متغير بيئة:**
    $env:PROBACT_LICENSE_KEY = "PB1.xxxxx.yyyyy"
    # macOS/Linux: export PROBACT_LICENSE_KEY="PB1.xxxxx.yyyyy"

## التحقق من الحالة
- أمر `/probact` داخل OpenCode، أو أداة `probact_status`، أو
  ملف الحالة: `~/.config/opencode/self-improve/.probact-guard-status.json`
  (حقول `licenseState` / `licenseEntitled` / `licenseCustomer` / `licenseExpires`).

الحالات: `beta-free-year` (السنة المجانية) · `licensed` · `expired` · `invalid-key`.

## بلا لايسن صالح
في بناء v0.12.0-beta: `probact-guard` يظل يعمل ويعرض الحالة وتعليمات التفعيل دائمًا.
**ملاحظة صريحة:** البلاغنات الـ14 الأخرى في هذا الفرع مكتوبة TypeScript مقروءة ولا تتحقق من اللايسن ذاتيًا ولا تُعطّل نفسها — راجع `PROTECTION.md`.

## ملاحظة أمان
المفتاح الخاص بالتوقيع عند البائع فقط ولا يُنشر أبدًا. التوكنات تُسرق
بسرقة النص نفسه فعاملها ككلمة سر — لا تنشر مفتاحك في أي مكان عام.
