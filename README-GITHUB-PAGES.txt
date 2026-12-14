SEMARfarm — GitHub Pages PWA package

Isi ZIP ini sudah diletakkan di root agar bisa dipakai sebagai GitHub Pages project site.
Jangan unggah folder app sebagai folder bertingkat; unggah file di dalam ZIP ini langsung ke root repository.

Langkah dari iPhone:
1. Ekstrak ZIP (Files/iCloud atau aplikasi ZIP).
2. Buka repository GitHub: tambakudang999-creator/Semarfarm-App.
3. Add file → Upload files, pilih seluruh file hasil ekstrak (index.html, manifest, ikon, firebase-messaging-sw.js).
4. Commit changes.
5. Repository → Settings → Pages → Deploy from a branch → Branch main → folder /(root) → Save.
6. Tunggu publikasi; alamat project site biasanya:
   https://tambakudang999-creator.github.io/Semarfarm-App/

Catatan:
- ZIP ini hanya berisi file web/PWA dari folder app. worker.js dan firestore.rules sengaja tidak dimasukkan ke website statis.
- Cloudflare Worker dan Firestore Rules tetap dikelola/deploy terpisah sesuai panduan asli.
- Jangan menaruh secret/service-account private key di repository.
- PWA dapat dipasang dari browser Android setelah situs HTTPS berhasil dibuka. Fitur push notification perlu diuji pada domain baru dan konfigurasi Firebase/Cloudflare yang sudah ada.
