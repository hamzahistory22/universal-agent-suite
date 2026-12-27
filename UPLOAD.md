# كيف ترفع Probact على GitHub (خطواتك أنت — دقيقتين)

الريبو جاهز محليًا ومُهيأ بـ git (كوميت أول منجز). جهازك ما فيه أداة `gh`،
فالخطوتان التاليتان بيدك فقط:

## الخطوة 1 — أنشئ الريبو على github.com
1. ادخل github.com وسجّل بحسابك `hamzahistory22`.
2. زر **New repository**، الاسم: `probact-suite`
3. اختر **Private** (موصى به — الكود مشوّش ومحمي باللايسن أصلًا) أو Public إن حبيت.
4. **لا تضف README ولا .gitignore** (الريبو عندك جاهز منهما) — اتركه فارغًا تمامًا.
5. اضغط **Create repository**.

## الخطوة 2 — ارفع من جهازك
```powershell
cd "$HOME\OneDrive\Bureau\probact"
git remote add origin https://github.com/hamzahistory22/probact-suite.git
git push -u origin main
```

## بدلًا عن ذلك (بدون git) — رفع يدوي من المتصفح
1. افتح صفحتك على `github.com/hamzahistory22/probact-suite`.
2. **Add file → Upload files** واسحب محتويات مجلد `plugins\` + الملفات الجذرية (`README.md`، `LICENSE`، `PROTECTION.md`، `install.ps1`، `UPLOAD.md`، مجلد `licensing\`).
3. نزّل مجلد `.git` — لا ترفعه، والملفات جاهزة بالفعل.

## تحديثات لاحقة
بعد أي تعديل محلي:
```powershell
cd "$HOME\OneDrive\Bureau\probact"
git add -A
git commit -m "وصف التحديث"
git push
```

## تنبيه أمان قبل الرفع
تأكد أن المجلد لا يحتوي أيًا من: `private.pem` أو ملفات `*.license` للعملاء.
هذه موجودة عندك في مكان خاص خارج هذا الفولدر أصلًا — فحص نهائي قبل الـ push:
```powershell
Get-ChildItem -Recurse -Include *.pem,*.license
```
إذا رجع أي شيء = لا ترفعها أبدًا.
