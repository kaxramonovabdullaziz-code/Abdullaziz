MAFIA ONLINE — BETA 0.1
=======================

MUHIM:
Bu ZIP ichida online xona yaratish/kirish va rollarni maxfiy tarqatish uchun boshlang‘ich loyiha bor.
Haqiqiy internet multiplayer ishlashi uchun Firebase loyihasini ulash SHART. Firebase sozlamalarisiz xona yaratish ishlamaydi.

1. FIREBASE SOZLASH
-------------------
A) https://console.firebase.google.com/ saytiga kiring.
B) "Add project" orqali yangi loyiha yarating.
C) Project ichida Web App (</>) qo‘shing.
D) Firebase sizga config beradi. firebase-config.js faylidagi BU_YERGA... qiymatlarni o‘sha config bilan almashtiring.
E) Authentication > Sign-in method > Anonymous ni yoqing.
F) Realtime Database > Create Database ni bosing.

2. REALTIME DATABASE QOIDALARI
------------------------------
Sinov uchun quyidagi qoidalar ishlatilishi mumkin, lekin ular ochiq test qoidalaridir.
Ommaga chiqarishdan oldin xavfsiz qoidalar yozish kerak. Maxfiy rollarni faqat tegishli o‘yinchi o‘qiy oladigan qilib server tomonda himoyalash zarur.

{
  "rules": {
    "rooms": {
      "$room": {
        ".read": "auth != null",
        ".write": "auth != null"
      }
    }
  }
}

OGOHLANTIRISH: Yuqoridagi qoidalar faqat vaqtinchalik sinov uchun. Bu qoidalar bilan o‘yin rollari to‘liq himoyalanmagan. Ochiq internetga tarqatmang.

3. GITHUB PAGES ORQALI OCHISH
-----------------------------
A) GitHub repository oching.
B) Ushbu ZIP ichidagi fayllarni chiqaring.
C) index.html, style.css, app.js, firebase-config.js fayllarini repository boshiga yuklang.
D) Repository Settings > Pages > Deploy from a branch > main > /(root) > Save ni tanlang.
E) GitHub Pages bergan sayt havolasini oching.

4. FAYLLAR
----------
index.html          — sahifa tuzilishi
style.css           — mobil dizayn
app.js              — xona, ulanish, rollarni tarqatish
firebase-config.js  — Firebase sozlamalari

5. HOZIRGI CHEGARALAR
---------------------
- 4–12 o‘yinchi.
- Xona yaratish va kod bilan kirish.
- QR-kod orqali xonaga taklif.
- Boshlovchi o‘yinni boshlaydi.
- Rollar maxfiy tarzda foydalanuvchi oynasida ko‘rsatiladi.
- Tun/kunduz, mafia harakati, tekshiruv, himoya, ovoz berish va g‘alaba shartlari hali keyingi versiyada qo‘shiladi.
- Firebase Realtime Database uchun production darajasidagi xavfsizlik qoidalari hali sozlanmagan.

Loyiha hali beta. Avval Firebase bilan test qiling, keyin APKga aylantirish bosqichiga o‘tamiz.
