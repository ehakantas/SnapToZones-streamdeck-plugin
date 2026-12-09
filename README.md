# SnapToZones · Stream Deck plugin

Stream Deck tuşları ve Stream Deck + dial'ları ile pencereleri [SnapToZones](https://apps.microsoft.com/detail/9P8SSW540N96) uygulamasında kaydettiğin zone'lara yerleştirir.

Plugin SnapToZones'un `settings.json` dosyasını **sadece okur**. Bu dosyaya hiçbir şey yazmaz ve SnapToZones'ta değişiklik gerektirmez. Layout'ları SnapToZones'ta değiştirdiğinde tuş ikonları birkaç saniye içinde kendiliğinden güncellenir.

## Aksiyonlar

| Aksiyon | Ne yapar |
| --- | --- |
| **Snap to zone** (tuş) | Pencereyi seçilen monitör, layout ve zone'a taşır. Zone olarak "Tam ekran" da seçilebilir. Tuş ikonu layout'un çizimidir ve hedef zone mavi gösterilir. |
| **Next zone** (tuş) | Pencereyi bulunduğu monitörün layout'unda sonraki (ya da önceki) zone'a taşır. |
| **Previous size** (tuş) | Plugin'in yerleştirdiği pencereyi eski boyutuna ve konumuna döndürür. |
| **Zone dial** (Stream Deck +) | Çevirince zone seçilir, dial'a basınca ya da şeride dokununca pencere oraya taşınır. Uzun dokunuş tam ekran yapar. "Monitörler" modunda çevirmek pencereyi monitörler arasında taşır ve aynı sıradaki zone'da tutar. |

Her aksiyon için hedef pencere iki türlü seçilebilir:

- **Aktif pencere:** O an önde olan pencere taşınır.
- **Belirli uygulama:** Açılır menüden açık uygulamalardan biri seçilir. Tuşa basınca o uygulamanın penceresi, öne getirmen gerekmeden taşınır. Uygulamanın birden çok penceresi varsa en son kullanılanı ya da her basışta sıradakini seçebilirsin. Uygulama kapalıysa tuş uyarı gösterir; istersen uygulama başlatılır ve açılınca taşınır.

### Güncellemede bozulmayan uygulama eşleme

Uygulama, sürüm numarası içermeyen bir kimlikle tanınır:

- **Store / MSIX uygulamaları** (WhatsApp, Spotify…) paket aile adıyla tanınır, örneğin `5319275A.WhatsAppDesktop_cv1g1gvanyjgm`. Güncelleme kurulum klasörünü değiştirir ama bu ad aynı kalır.
- **Klasik programlarda** yalnızca `.exe` dosya adı kullanılır, klasör yolu kullanılmaz. Bu yüzden `app-1.0.9\Discord.exe` gibi sürümlü klasörlere kurulan programlar da eşleşmeye devam eder.
- **Yedek olarak**, exe adındaki sürüm kısmı atılarak karşılaştırma yapılır. Örneğin `WhatsApp1.1.exe` ve `WhatsApp1.2.exe` ikisi de `whatsapp` ile eşleşir.

## Gereksinimler

- Windows 10 veya 11 (64 bit)
- Stream Deck uygulaması 7.1 veya üzeri
- SnapToZones (Store veya installer sürümü), en az bir kez açılmış olmalı

## Geliştirme

```bash
npm install
npm test            # birim testleri (geometri, settings okuma, uygulama eşleme)
npm run typecheck
npm run build       # bin/plugin.js + koffi (Windows x64 native modülü)
npx streamdeck link com.ehakantas.snaptozones.sdPlugin   # Stream Deck'e bağla (Windows'ta)
npm run watch       # değişiklikte yeniden derle ve plugin'i yeniden başlat
```

Windows API'lerine [koffi](https://koffi.dev/) (FFI) ile erişilir. Native modül paketlenmez; `scripts/copy-native.mjs` onu `bin/node_modules` içine kopyalar. Linux veya macOS'ta derlerken Windows ikilisi `npm pack` ile indirilir.

### Dosya yapısı

- `src/core/`: platformdan bağımsız mantık (zone → piksel, settings.json okuma, uygulama kimliği). Bunların hepsi test edilir.
- `src/win/`: Win32 katmanı (monitörler, pencere listesi, pencere taşıma).
- `src/actions/`: Stream Deck aksiyonları.
- `com.ehakantas.snaptozones.sdPlugin/ui/`: ayar ekranları (Property Inspector), derleme gerektirmeyen düz HTML/JS.

Zone hesabı, çerçeve telafisi ve monitör kimliği SnapToZones'taki `ZoneGeometry`, `FrameCompensation` ve `MonitorEnumerator` ile aynı kurallara göre yazıldı. Bu sayede plugin pencereyi SnapToZones'la aynı piksellere yerleştirir.
