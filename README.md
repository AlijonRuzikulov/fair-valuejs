# Fair Value — boshqaruv paneli (HTML / CSS / JS)

[fair-value](https://github.com/AlijonRuzikulov/fair-value) (Laravel) loyihasining **admin paneli** sof HTML, CSS va JavaScript’da.
Server, ma’lumotlar bazasi va yig‘ish (build) bosqichi kerak emas — hamma narsa brauzerda ishlaydi.

## Ishga tushirish

- `index.html` faylini brauzerda oching (ikki marta bosish kifoya), **yoki**
- istalgan statik serverda: `python -m http.server 8000` → <http://localhost:8000>, **yoki**
- GitHub Pages: *Settings → Pages → Branch: main / root*.

## Kirish uchun sinov foydalanuvchilari

| Login        | Parol       | Rol           |
|--------------|-------------|---------------|
| `admin`      | `admin12345`| Administrator |
| `baholovchi` | `baho12345` | Baholovchi    |
| `operator`   | `operator123`| Operator     |

Birinchi kirgandan keyin *Profil* bo‘limida parolni almashtiring.

## Imkoniyatlar

- **Bosh sahifa** — statistika, 12 oylik grafik, holatlar, so‘nggi obyektlar, baholovchilar yuklamasi, Markaziy bank kurslari (cbu.uz).
- **Mijozlar** (jismoniy / yuridik shaxs) va ularning obyektlari.
- **Baholash obyektlari** — ko‘chmas mulk (noturar / turar joy), mol-mulk, avtotransport, boshqa mol-mulk.
  Ish jarayoni: *Yangi → Jarayonda → Tekshiruvda → Yakunlangan* (hisobot raqami `YYYY/NNNN` avtomatik), ma’lumotnomani chop etish.
- **Yetkazilgan zarar** — avto zarar hisob-kitobi (ehtiyot qismlar, eskirish, ishlar, bo‘yoq, tovar qiymati yo‘qotilishi),
  ehtiyot qismlar, kichik qismlar, ta’mir normalari va avtomobil modellari katalogi (CSV import/eksport).
- **Baholash plyus** — qiyosiy, xarajat va daromad yondashuvlari, natijalarni kelishtirish, valyuta kalkulyatori.
- **Boshqaruv** (faqat administrator) — foydalanuvchilar, tashkilotlar, viloyat va tumanlar, audit jurnali,
  tizim holati (zaxira nusxa / tiklash), sozlamalar.
- Lotin / kirill yozuvi, Excel uchun CSV eksport, mobil qurilmalarga moslashgan.

## Ma’lumotlar qayerda saqlanadi

Barcha ma’lumotlar brauzerning `localStorage` xotirasida (`fairvalue-js-db` kaliti) saqlanadi —
ya’ni har bir brauzer/kompyuterda alohida. Ma’lumot yo‘qolmasligi uchun
*Boshqaruv → Tizim holati → Zaxira nusxa (JSON)* orqali muntazam nusxa oling; xuddi shu yerda tiklash mumkin.

## Tuzilishi

```
index.html          — yagona sahifa
css/app.css         — dizayn
css/roboto.css      — mahalliy Roboto shrifti (fonts/)
js/core.js          — yordamchi funksiyalar, SHA-256
js/i18n.js          — lotin ↔ kirill
js/store.js         — localStorage “ma’lumotlar bazasi”, kirish/chiqish
js/seed.js          — namuna ma’lumotlar
js/modules.js       — bo‘limlar ta’rifi (maydonlar, ustunlar, filtrlar)
js/pages/*.js       — sahifalar (ro‘yxat, forma, ko‘rish, bosh sahifa, zarar, asboblar, boshqaruv)
js/app.js           — marshrutlash (#/...), menyu, yuqori panel
js/data/            — viloyat/tumanlar va mo‘ljallar ro‘yxati
```

> Eslatma: bu statik versiya — parollar faqat brauzerda xeshlanadi, ma’lumotlar serverga yuborilmaydi.
> Bir nechta foydalanuvchi umumiy bazada ishlashi uchun server qismi (masalan, asl Laravel loyiha) kerak bo‘ladi.
