# Fair Value — boshqaruv paneli (HTML / CSS / JS)

[fair-value](https://github.com/AlijonRuzikulov/fair-value) (Laravel) loyihasining **admin paneli** sof HTML, CSS va JavaScript’da.
Server, ma’lumotlar bazasi va yig‘ish (build) bosqichi kerak emas — hamma narsa brauzerda ishlaydi.

## Ishga tushirish

- `index.html` faylini brauzerda oching (ikki marta bosish kifoya), **yoki**
- istalgan statik serverda: `python -m http.server 8000` → <http://localhost:8000>, **yoki**
- GitHub Pages: *Settings → Pages → Branch: main / root*.

## O‘z serverida ishlatish (himoyalangan kirish)

O‘zbekistondagi serverda (VPS) sayt va uning serveri bitta Node.js jarayonida ishlaydi — tashqi paketlar kerak emas:

```
node --version        # 22.13 yoki yangiroq
npm start             # http://127.0.0.1:8080
```

Server bo‘lsa sayt buni o‘zi aniqlaydi va kirish server orqali ishlaydi:

- parollar serverda `scrypt` bilan (har biriga alohida tuz) saqlanadi, brauzerda parol saqlanmaydi;
- seans — JavaScript o‘qiy olmaydigan `HttpOnly; SameSite=Strict` cookie; 2 soat harakatsizlikdan
  yoki 12 soatdan keyin tugaydi; parol almashtirilsa yoki xodim o‘chirilsa boshqa seanslar yopiladi;
- parolni taxmin qilish cheklangan (bir hisob + bir manzildan 15 daqiqada 5 ta xato);
- kirishlar, xatolar, parol o‘zgarishlari serverdagi `auth_events` jadvaliga yoziladi;
- xodimlar serverda; administrator bergan parol birinchi kirishda almashtiriladi;
- **barcha ma’lumot serverda** (obyektlar, mijozlar, kataloglar, qadamlar, audit jurnali):
  brauzer faqat xodimga ruxsat etilganini oladi va xotirada ushlaydi (kompyuterda qolmaydi);
  har bir o‘zgarishni server rollar qoidasi bo‘yicha tekshiradi — F12 orqali yuborilgan
  o‘zgarish ham rad etiladi; tashkilotlar bir-birining ma’lumotini ko‘rmaydi;
  audit jurnalini server yozadi (kim, qayerdan — brauzerning so‘zi emas), uni o‘zgartirib bo‘lmaydi;
- birinchi bosh administrator kirganda shu brauzerdagi eski ma’lumot bir marta serverga ko‘chiriladi
  (eski nusxa brauzerda `fairvalue-db-v3-sent-to-server` nomi bilan qoladi).

- **fayllar ham serverda** (obyekt hujjatlari, analog rasmlari, kompaniya hujjatlari):
  `server/data/files/` papkasida; faylni faqat uning yozuvini ko‘ra oladigan xodim ochadi;
  rasm va PDF dan boshqa fayllar faqat yuklab olinadi (sahifada ishga tushmaydi);
  yozuv o‘chirilsa fayl ham o‘chadi; eski brauzer fayllari bir marta serverga o‘tkaziladi va
  server aynan shu baytlarni olganini tasdiqlagandan keyingina brauzerdan o‘chiriladi.

- **har kecha shifrlangan zaxira nusxa** (baza + fayllar) `server/backups/` ga olinadi va qayta o‘qib
  tekshiriladi; tiklash — `node server/restore.js <fayl>`; kalit birinchi ishga tushirishda bir marta chiqadi;
- Content-Security-Policy (faqat saytning o‘z skriptlari), API ga so‘rovlar cheklovi, 2 soat harakatsizlikda
  seans yopiladi (sahifaning o‘zi yuboradigan so‘rovlar seansni uzaytirmaydi).

Serverga o‘rnatish, nginx/HTTPS, systemd va zaxira nusxalarni tashqariga ko‘chirish: [deploy/README.md](deploy/README.md).

Birinchi ishga tushirishda administrator yaratiladi va uning tasodifiy paroli **bir marta** konsolga chiqadi
(yoki `FV_ADMIN_PASSWORD` bilan bering). Baza: `server/data/fairvalue.db` (gitga ham, saytga ham chiqmaydi).
Boshqa sozlamalar `server/index.js` boshida yozilgan. Ishlab chiqarishda nginx orqasida HTTPS bilan
va `FV_TRUST_PROXY=1` bilan ishga tushiring.

Server bo‘lmasa (Cloudflare yoki faylni ochish) sayt avvalgidek, faqat brauzerning o‘zida ishlaydi.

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
