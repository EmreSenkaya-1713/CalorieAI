# CalorieAI

Fotoğraf, barkod ve manuel kayıtlarla öğünlerini takip edebileceğin mobil ve web uygulaması. Günlük kalori ve makro hedeflerini, su tüketimini ve kilo değişimini tek panelde görüntüler.

## Ekranlar

| Giriş | Günlük panel | Yemek tarayıcı |
| --- | --- | --- |
| ![Giriş](docs/screenshots/login.jpg) | ![Günlük panel](docs/screenshots/dashboard.jpg) | ![Yemek tarayıcı](docs/screenshots/scanner.jpg) |

| Barkod | Öğün geçmişi | Öğün ekleme |
| --- | --- | --- |
| ![Barkod](docs/screenshots/barcode.jpg) | ![Öğün geçmişi](docs/screenshots/history.jpg) | ![Öğün ekleme](docs/screenshots/add-meal.jpg) |

| Panel geçmişi | Profil | Profil ayarları |
| --- | --- | --- |
| ![Panel geçmişi](docs/screenshots/panel-history.jpg) | ![Profil](docs/screenshots/profile.jpg) | ![Profil ayarları](docs/screenshots/profile-settings.jpg) |

## Özellikler

- **Öğün analizi** — Kamera veya galeriden seçilen fotoğraftaki yemekleri ve tahmini porsiyonları analiz eder. Kullanıcı gramajı ve yemekleri düzenleyebilir.
- **Barkod okuma** — Open Food Facts üzerinden paketli ürünlerin 100 g başına besin değerlerini sorgular. Barkod elle de girilebilir.
- **Günlük panel** — Kalori hedefi, alınan ve kalan kalori, protein, karbonhidrat ve yağ takibi ile günlük ve aylık geçmiş.
- **Öğün günlüğü** — Fotoğraflı geçmiş, yemek arama, manuel besin değerleri, sık tüketilenlerden ekleme, düzenleme ve silme.
- **Su takibi** — 250/500 ml ekleme, son kaydı geri alma ve cihazda saklanan günlük hedef.
- **Kilo takibi** — Profildeki kilo değişikliklerini kaydeder ve zaman içindeki değişimi grafikte gösterir.
- **Profil ve hatırlatmalar** — Günlük beslenme hedefleri, profil bilgileri ve isteğe bağlı öğün bildirimleri.
- **Mobil ve web** — Expo/React Native ile Android, iOS ve tarayıcı arayüzü.

## Mimari

| Katman | Teknolojiler |
| --- | --- |
| Mobil ve web | React Native, Expo, React Navigation, React Native Web, SVG |
| API | Node.js, Express, Zod |
| Veritabanı | Microsoft SQL Server, `mssql` |
| Kimlik doğrulama | JWT, bcryptjs |
| Görsel analiz | OpenAI uyumlu API, Gemini veya mock sağlayıcı |
| Ürün verisi | Open Food Facts |
| Testler | Jest, Supertest |

Görsel analiz yemek adını ve porsiyonu tahmin eder. Eşleşen yemeklerin makroları SQL Server besin kataloğundaki 100 g değerlerinden hesaplanır. Eşleşmeyen değerler tahmin olarak işaretlenir.

```text
calorie-ai-mobile/     Expo mobil ve web uygulaması
calorie-ai-api/        Express API, SQL şeması ve testler
  sql/                Veritabanı şeması ve başlangıç verileri
docs/screenshots/     README ekran görüntüleri
```

## Yerel kurulum

Gereksinimler — Node.js, npm, Microsoft SQL Server ve mobil test için Expo uyumlu bir cihaz veya emülatör.

### 1. Veritabanı ve API

Proje kökünden başlayın.

```powershell
cd calorie-ai-api
npm install
Copy-Item .env.example .env
```

`.env` dosyasında SQL Server bağlantısını ve güçlü bir `JWT_SECRET` değerini ayarlayın. Web ve mobil için örnek port `PORT=5050` olarak kullanılabilir. Gerçek görsel analiz için `AI_PROVIDER` değerini `openai` veya `gemini` yapıp ilgili API anahtarını girin. Anahtar olmadan `mock` modu ile geliştirme yapılabilir.

SQL Server üzerinde şema ve başlangıç verilerini çalıştırın. Sunucu adını kendi kurulumunuza göre değiştirin.

```powershell
sqlcmd -S "localhost\SQLEXPRESS" -E -f 65001 -i sql/schema.sql
sqlcmd -S "localhost\SQLEXPRESS" -E -f 65001 -i sql/seed.sql
npm run dev
```

API sağlık kontrolü [http://localhost:5050/api/health](http://localhost:5050/api/health) adresindedir. Mevcut bir `.env` dosyanız varsa kopyalama adımını atlayın.

### 2. Mobil uygulama

Yeni bir terminalde proje kökünden başlayın.

```powershell
cd calorie-ai-mobile
npm install
Copy-Item .env.example .env
```

`.env` içindeki `EXPO_PUBLIC_API_URL` değerini bilgisayarınızın yerel IP adresine ve API portuna göre düzenleyin. Örneğin `http://192.168.1.33:5050/api`. Telefon ve bilgisayar aynı ağda olmalıdır.

```powershell
npx expo start
```

QR kodunu Expo ile uyumlu cihazdan okutun. Android emülatöründe API adresi `http://10.0.2.2:5050/api` olabilir.

### 3. Web uygulaması

`calorie-ai-mobile` klasöründe web çıktısını oluşturun.

```powershell
npm run build:web
```

API çalışırken [http://localhost:5050](http://localhost:5050) adresini açın. Web ekranlarında değişiklik yaptığınızda çıktıyı yeniden oluşturun. Canlı geliştirme için `npm run web` komutunu da kullanabilirsiniz.

Web bildirimleri tarayıcı izniyle ve sekme açıkken çalışır. Kamera erişimi için güvenli bağlam gerekir; `localhost` desteklenir.

## Testler

```powershell
cd calorie-ai-api
npm test
```

Testler API sağlık kontrolünü, yetkilendirmeyi, besin hesaplamalarını, barkod yanıtlarını, tarih sorgularını ve kilo kaydını kapsar.
