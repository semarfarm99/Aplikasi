importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js','https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js');
firebase.initializeApp({apiKey:"AIzaSyDH03xXp8Vgn21YamGw4Cr4QReWFpK4qO0",authDomain:"semarapp99.firebaseapp.com",projectId:"semarapp99",storageBucket:"semarapp99.firebasestorage.app",messagingSenderId:"738890127489",appId:"1:738890127489:web:024a0cf04cfb1395239580"});
const messaging=firebase.messaging();
// Pesan dikirim sebagai data-only, jadi notifikasi ditampilkan di sini (tidak dobel).
messaging.onBackgroundMessage(p=>{const d=p.data||{};return self.registration.showNotification(d.title||'SEMARfarm',{body:d.body||'',icon:'./icon-192.png',badge:'./icon-192.png',tag:d.tag||undefined,data:{url:d.url||'./'}})});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>{for(const c of l){if('focus' in c)return c.focus()}return clients.openWindow((e.notification.data&&e.notification.data.url)||'./')}))});
