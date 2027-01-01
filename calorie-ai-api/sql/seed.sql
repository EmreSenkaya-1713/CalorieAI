-- CalorieAI Seed Data: Common Turkish, Home-Cooked & Fast-Food items (per 100g, UTF-8)
USE CalorieAI;
GO

-- Re-seed cleanly only if empty or mojibake detected; preserve existing Meals FK links
MERGE dbo.FoodItems AS target
USING (VALUES
    (N'Izgara Tavuk Göğsü', N'Grilled Chicken Breast', N'tavuk,chicken,tavuk gogsu,grilled chicken', N'Protein', 165, 31.0, 0.0, 3.6, 0.0, 150, N'adet/porsiyon'),
    (N'Pirinç Pilavı', N'White Rice', N'pilav,rice,pirinc', N'Karbonhidrat', 130, 2.7, 28.0, 0.3, 0.4, 150, N'porsiyon'),
    (N'Bulgur Pilavı', N'Bulgur Pilaf', N'bulgur,pilaf', N'Karbonhidrat', 110, 3.4, 21.0, 1.5, 4.5, 160, N'porsiyon'),
    (N'Çoban Salata', N'Shepherd Salad', N'salata,salad,yesil salata,domates salatalik', N'Sebze', 45, 1.2, 6.0, 2.0, 2.0, 150, N'kase'),
    (N'Haşlanmış Yumurta', N'Boiled Egg', N'yumurta,egg', N'Protein', 155, 12.6, 1.1, 10.6, 0.0, 55, N'adet'),
    (N'Tam Buğday Ekmeği', N'Whole Wheat Bread', N'ekmek,bread,tam bugday', N'Karbonhidrat', 247, 13.0, 41.0, 3.4, 7.0, 35, N'dilim'),
    (N'Beyaz Peynir', N'Feta Cheese', N'peynir,feta,white cheese', N'Süt Ürünleri', 264, 14.2, 4.1, 21.3, 0.0, 40, N'dilim'),
    (N'Zeytin', N'Olives', N'siyah zeytin,yesil zeytin,olive', N'Sağlıklı Yağ', 145, 1.0, 3.8, 15.3, 3.2, 25, N'porsiyon'),
    (N'Avokado', N'Avocado', N'avocado', N'Sağlıklı Yağ', 160, 2.0, 8.5, 14.7, 6.7, 80, N'yarım adet'),
    (N'Izgara Somon', N'Grilled Salmon', N'somon,salmon,balik,fish', N'Protein', 208, 20.4, 0.0, 13.4, 0.0, 160, N'fileto'),
    (N'Köfte', N'Meatballs', N'izgara kofte,meatball,dana kofte', N'Protein', 225, 18.0, 6.0, 14.5, 0.5, 120, N'4 adet'),
    (N'Mercimek Çorbası', N'Lentil Soup', N'corba,mercimek,lentil soup', N'Çorba', 65, 3.8, 10.5, 1.0, 2.8, 250, N'kase'),
    (N'Yoğurt', N'Plain Yogurt', N'yogurt,suzme yogurt', N'Süt Ürünleri', 61, 3.5, 4.7, 3.3, 0.0, 150, N'kase'),
    (N'Yulaf Ezmesi', N'Oatmeal', N'yulaf,oats,oatmeal', N'Karbonhidrat', 389, 16.9, 66.3, 6.9, 10.6, 50, N'porsiyon'),
    (N'Muz', N'Banana', N'banana', N'Meyve', 89, 1.1, 22.8, 0.3, 2.6, 120, N'adet'),
    (N'Elma', N'Apple', N'apple', N'Meyve', 52, 0.3, 13.8, 0.2, 2.4, 150, N'adet'),
    (N'Badem', N'Almonds', N'almond,kuruyemis', N'Kuruyemiş', 579, 21.2, 21.6, 49.9, 12.5, 30, N'avuç'),
    (N'Humus', N'Hummus', N'hummus,nohut', N'Meze', 166, 7.9, 14.3, 9.6, 6.0, 60, N'porsiyon'),
    (N'Makarna', N'Cooked Pasta', N'pasta,spaghetti,penne', N'Karbonhidrat', 158, 5.8, 30.9, 0.9, 1.8, 180, N'porsiyon'),
    (N'Izgara Sebze', N'Grilled Vegetables', N'kabak,patlican,biber,vegetables', N'Sebze', 65, 2.0, 9.0, 2.5, 3.0, 150, N'porsiyon'),
    (N'Tavuk Burger', N'Chicken Burger', N'crispy chicken,chicken sandwich,tavuklu burger,popeyes', N'Fast Food', 265, 14.5, 24.0, 12.5, 1.5, 180, N'adet'),
    (N'Hamburger', N'Hamburger', N'burger,cheeseburger,dana burger', N'Fast Food', 275, 15.0, 26.0, 12.0, 1.5, 180, N'adet'),
    (N'Patates Kızartması', N'French Fries', N'patates,fries,french fries,chips', N'Fast Food', 312, 3.4, 41.0, 15.0, 3.8, 120, N'porsiyon'),
    (N'Soğan Halkası', N'Onion Rings', N'sogan halkasi,onion ring,onion rings', N'Fast Food', 340, 4.2, 38.0, 19.0, 2.5, 100, N'porsiyon'),
    (N'Tavuk Nugget', N'Chicken Nuggets', N'nugget,tavuk parca,fried chicken,chicken tenders', N'Fast Food', 296, 15.0, 16.0, 19.0, 0.9, 110, N'6 adet'),
    (N'Kola', N'Cola', N'cola,coca cola,pepsi,gazli icecek', N'İçecek', 42, 0.0, 10.6, 0.0, 0.0, 330, N'kutu'),
    (N'Ketçap', N'Ketchup', N'ketchup,domates sosu', N'Sos', 112, 1.7, 26.0, 0.1, 0.3, 20, N'paket'),
    (N'Mayonez', N'Mayonnaise', N'mayo,mayonnaise,sarımsaklı mayonez', N'Sos', 680, 1.0, 1.0, 75.0, 0.0, 20, N'paket'),
    (N'Pizza', N'Pizza', N'karisik pizza,margarita,pepperoni', N'Fast Food', 266, 11.0, 33.0, 10.0, 2.3, 180, N'2 dilim'),
    (N'Tavuk Döner', N'Chicken Doner', N'tavuk durum,tavuk doner,chicken wrap,chicken shawarma', N'Türk Mutfağı', 215, 16.0, 18.0, 9.0, 1.5, 220, N'porsiyon'),
    (N'Et Döner', N'Beef Doner', N'et doner,et durum,doner durum,iskender,beef wrap,lamb doner,doner', N'Türk Mutfağı', 240, 17.5, 16.0, 11.5, 1.2, 220, N'porsiyon'),
    (N'Lahmacun', N'Lahmacun', N'turkish pizza', N'Türk Mutfağı', 220, 10.5, 29.0, 6.8, 2.2, 120, N'adet'),
    (N'Menemen', N'Menemen', N'yumurtali domates,scrambled eggs', N'Kahvaltı', 115, 6.2, 4.5, 8.0, 1.0, 220, N'porsiyon'),
    (N'Simit', N'Turkish Bagel', N'gevrek,sesame bagel', N'Kahvaltı', 320, 10.0, 56.0, 6.2, 3.0, 100, N'adet'),
    (N'Cacık', N'Cacik', N'cacik,tzatziki,yogurtlu salatalik', N'Meze', 55, 3.2, 4.0, 2.8, 0.4, 150, N'kase'),
    (N'Beyti Kebap', N'Beyti Kebab', N'beyti,sarma beyti,kebap,kebab', N'Türk Mutfağı', 255, 15.5, 19.0, 13.0, 1.4, 240, N'porsiyon'),
    (N'Mevsim Salata', N'Seasonal Salad', N'mevsim salata,akdeniz salata,karisik salata', N'Sebze', 40, 1.1, 5.5, 1.5, 2.2, 150, N'kase'),
    (N'Ayran', N'Ayran', N'ayran,yogurt drink', N'İçecek', 38, 1.8, 2.8, 2.0, 0.0, 250, N'bardak'),
    (N'Mantar Güveç', N'Mushroom Casserole', N'guvec,mantar,kasarli mantar', N'Sıcak Meze', 145, 7.5, 6.0, 10.5, 1.8, 180, N'porsiyon')
) AS source (NameTr, NameEn, Aliases, Category, CaloriesPer100g, ProteinPer100g, CarbsPer100g, FatPer100g, FiberPer100g, DefaultPortionG, PortionUnit)
ON target.NameEn = source.NameEn
WHEN MATCHED THEN
    UPDATE SET
        NameTr = source.NameTr,
        Aliases = source.Aliases,
        Category = source.Category,
        CaloriesPer100g = source.CaloriesPer100g,
        ProteinPer100g = source.ProteinPer100g,
        CarbsPer100g = source.CarbsPer100g,
        FatPer100g = source.FatPer100g,
        FiberPer100g = source.FiberPer100g,
        DefaultPortionG = source.DefaultPortionG,
        PortionUnit = source.PortionUnit
WHEN NOT MATCHED THEN
    INSERT (NameTr, NameEn, Aliases, Category, CaloriesPer100g, ProteinPer100g, CarbsPer100g, FatPer100g, FiberPer100g, DefaultPortionG, PortionUnit)
    VALUES (source.NameTr, source.NameEn, source.Aliases, source.Category, source.CaloriesPer100g, source.ProteinPer100g, source.CarbsPer100g, source.FatPer100g, source.FiberPer100g, source.DefaultPortionG, source.PortionUnit);
GO
