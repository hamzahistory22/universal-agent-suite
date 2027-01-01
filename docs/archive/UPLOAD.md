# Probact على GitHub — الحالة وخطوات التحديث

## الحالة الحالية
- الريبو **حيّ ومنشور**: https://github.com/hamzahistory22/universal-agent-suite (الفرع `main`، والـ`remote origin` مضبوط محليًا).
- أُضيف في Beta v0.10: `README.md` بالإنجليزية احترافيًا، `package.json` (بيانات انتشار)، `config.json` (تفعيل/تعطيل الوحدات عند التثبيت)، `.github/FUNDING.yml` (زر السبونسر — يُفعَّل بعد تسجيل المالك في GitHub Sponsors)، والبلاغن الحادي عشر `plugins/smart-orchestrator/`.

## تحديثات لاحقة (من جهازك)
```powershell
cd "$HOME\OneDrive\Bureau\probact"
git add -A
git commit -m "وصف التحديث"
git push
```

## قبل أي رفع — فحص أمان سريع
تأكد أن المجلد لا يحتوي أيًا من: `*.pem` أو `*.license` أو `*.key` أو `.env` (المفتاح الخاص عند البائع خارج الريبو أصلًا):
```powershell
Get-ChildItem -Recurse -Include *.pem,*.license,*.key,.env
```
إذا رجع أي شيء = لا ترفع.

## حقول About في صفحة الريبو (SEO)
املأها من صفحة الريبو ← **About (الترس)**:
- **Description:** النص الجاهز موجود في `package.json` (حقل `description`) — انسخه كما هو (أقل من 350 حرفًا).
- **Website:** اتركه فارغًا (لا يوجد موقع مستقل) أو ضع `https://opencode.ai`.
- **Topics:** من `package.json` (حقل `keywords`) — انسخها إلى خانة Topics، ثم Save.
- في **Include in the home page**: اترك **Releases** مفعّلًا؛ **Packages** لا فائدة منه الآن (لا توجد حزم منشورة) فألغِه.
