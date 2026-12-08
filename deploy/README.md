# Serverga o‘rnatish (O‘zbekistondagi VPS)

Bu papkadagi fayllar — namunalar: domen nomini o‘zingiznikiga almashtiring.

| Fayl | Qayerga |
|------|---------|
| `fairvalue.service` | `/etc/systemd/system/fairvalue.service` |
| `nginx.conf` | `/etc/nginx/sites-available/fairvalue` |
| `fairvalue-proxy.conf` | `/etc/nginx/fairvalue-proxy.conf` |

## Qadamlar

1. Ubuntu 22.04/24.04 da Node.js 22.13+ va nginx o‘rnating.
2. `fairvalue` tizim foydalanuvchisini yarating va loyihani `/opt/fairvalue` ga yuklang
   (buyruqlar `fairvalue.service` boshida yozilgan).
3. `systemctl enable --now fairvalue`, keyin `journalctl -u fairvalue` da:
   - birinchi administratorning **paroli** (bir marta chiqadi, birinchi kirishda almashtiriladi);
   - zaxira nusxalar **kaliti** (bir marta chiqadi) — uni seyf / parol menejerida, serverdan alohida saqlang.
4. nginx fayllarini joylang, HTTPS sertifikatini oling (`certbot --nginx -d domen.uz`),
   `nginx -t && systemctl reload nginx`.
5. Brauzerda `https://domen.uz` ni oching → *Tizim holati* sahifasida hamma qatorlar yashil bo‘lishi kerak.
6. Server xavfsizlik devori: faqat 22 (SSH), 80, 443 ochiq; 8080 tashqaridan yopiq
   (`ufw allow OpenSSH && ufw allow 'Nginx Full' && ufw enable`). SSH ga faqat kalit bilan kiring.

## Zaxira nusxalar

- Har kecha soat 02:30 da `server/backups/` ga shifrlangan nusxa olinadi (baza + fayllar,
  AES-256-GCM), olingandan keyin qayta o‘qib tekshiriladi; oxirgi 14 tasi saqlanadi.
  *Tizim holati* sahifasida oxirgi nusxa va «Hozir zaxira nusxa olish» tugmasi bor.
- **Nusxalarni serverdan tashqariga ham ko‘chiring** (O‘zbekistondagi boshqa server yoki disk),
  masalan har kuni:

  ```
  rsync -a /opt/fairvalue/server/backups/ zaxira@boshqa-server:/srv/fairvalue/
  ```

  Disk buzilsa yoki server o‘g‘irlansa, faqat shu nusxa qoladi. Nusxalar shifrlangan —
  kalitsiz ularni hech kim ocha olmaydi (siz ham), shuning uchun kalitni yo‘qotmang.
- Tiklash (server ishlayotgan ma’lumotga tegmaydi, yangi papkaga ochadi):

  ```
  node server/restore.js server/backups/fairvalue-2026-12-08-023000.fvbak /opt/fairvalue/server/restored
  systemctl stop fairvalue
  mv server/data server/data-eski && mv server/restored server/data && chown -R fairvalue: server/data
  systemctl start fairvalue
  ```

  Kalit `FV_BACKUP_KEY` dan yoki `server/data/backup.key` dan olinadi.
- Oyda bir marta tiklashni boshqa kompyuterda sinab ko‘ring: tiklanmagan nusxa — nusxa emas.

## Himoya qatlamlari

- HTTPS (nginx), HSTS; cookie faqat HTTPS orqali, JavaScript o‘qiy olmaydi.
- Content-Security-Policy: faqat saytning o‘z skriptlari ishlaydi (kiritilgan `<script>` ishlamaydi).
- Kirish: server va nginx darajasida taxmin qilish cheklovi; API ga bir manzildan daqiqasiga 600 so‘rov.
- 2 soat hech narsa qilinmasa seans yopiladi (sahifa o‘zi yuboradigan so‘rovlar seansni uzaytirmaydi).
- systemd: jarayon faqat `server/data` va `server/backups` ga yoza oladi.
- Sinov bazasini ishlab chiqarishga olib o‘tmang: birinchi ishga tushirishda `server/data/` bo‘sh bo‘lsin.
