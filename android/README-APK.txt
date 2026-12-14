SEMARfarm Android APK via GitHub Actions

APK ini membungkus website SEMARfarm yang sudah di-host di Vercel. Website, Firebase, dan Cloudflare tetap berjalan seperti sebelumnya.

Cara build:
1. Buka repository GitHub SEMARfarm-App.
2. Pilih tab Actions.
3. Pilih workflow "Build SEMARfarm Android APK".
4. Tekan Run workflow.
5. Masukkan URL Vercel SEMARfarm lengkap dengan https://.
6. Jalankan workflow dan tunggu status selesai (hijau).
7. Buka run yang selesai, bagian Artifacts, unduh SEMARfarm-Android-APK.zip.
8. Ekstrak ZIP, lalu install app-debug.apk di Android/tablet. Jika diminta, izinkan instalasi dari sumber ini.

Catatan:
- Ini APK debug untuk uji/pemakaian internal, belum APK release yang ditandatangani untuk Play Store.
- Pastikan URL Vercel benar dan dapat dibuka publik tanpa login Vercel.
- Workflow tidak mengubah file aplikasi web.
