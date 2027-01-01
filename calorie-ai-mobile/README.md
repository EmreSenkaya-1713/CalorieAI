# CalorieAI Mobil ve Web

Expo ve React Native ile geliştirilen ortak mobil ve web arayüzü. Günlük panel, yemek tarayıcı, barkod, öğün geçmişi ve profil ekranlarını içerir.

## Mobil

```powershell
npm install
Copy-Item .env.example .env
```

Mevcut `.env` dosyanız varsa kopyalamayın. `EXPO_PUBLIC_API_URL` değerini API sunucusunun adresine göre düzenleyin. Fiziksel cihaz için bilgisayarınızın yerel IP adresini kullanın.

```powershell
npx expo start
```

## Web

```powershell
npm run web
```

API çalışırken geliştirme sunucusunu açabilirsiniz. API üzerinden yayınlanacak web çıktısı için

```powershell
npm run build:web
```

Ardından API sunucusunun adresini açın. Varsayılan yerel kurulum örneği [http://localhost:5050](http://localhost:5050).

Web bildirimleri sekme açıkken çalışır. Kamera erişimi tarayıcı izni ve güvenli bağlam gerektirir.
