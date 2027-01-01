# CalorieAI API

Express ve SQL Server tabanlı CalorieAI servisidir. JWT ile korunan öğün, profil, hedef, su ve kilo uç noktalarını sunar.

## Çalıştırma

```powershell
npm install
Copy-Item .env.example .env
```

`.env` içinde `PORT=5050`, SQL Server bağlantı bilgileri ve güçlü bir `JWT_SECRET` ayarlayın. Var olan `.env` dosyanızı koruyun. Görsel analiz için `AI_PROVIDER` değerini `openai`, `gemini` veya `mock` olarak seçin ve gerekiyorsa ilgili anahtarı tanımlayın.

```powershell
sqlcmd -S "localhost\SQLEXPRESS" -E -f 65001 -i sql/schema.sql
sqlcmd -S "localhost\SQLEXPRESS" -E -f 65001 -i sql/seed.sql
npm run dev
```

Sunucu adını kendi SQL Server kurulumunuza göre değiştirin. Web arayüzünü sunmak için mobil klasöründe `npm run build:web` çalıştırın.

## Uç noktalar

| Yol | İşlev |
| --- | --- |
| `/api/health` | Servis durumu |
| `/api/auth` | Kayıt, giriş ve oturum |
| `/api/users` | Profil ve günlük hedefler |
| `/api/foods` | Besin arama, sık tüketilenler ve barkod |
| `/api/ai/analyze` | Fotoğraftan yemek analizi |
| `/api/meals` | Öğün günlüğü |
| `/api/dashboard` | Günlük özet ve geçmiş |
| `/api/water`, `/api/weight` | Su ve kilo kayıtları |

```powershell
npm test
```

API anahtarlarını ve kullanıcı fotoğraflarını depoya eklemeyin.
