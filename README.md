# yılan

<p align="center">
  <img src="docs/preview.png" alt="Yılan: menü ve oyun ekranı / menu and game screen" height="300">
  <img src="docs/preview.gif" alt="Yılan oynanırken / Yılan being played" height="300">
</p>

**Türkçe** · [English](#english)

Eski tuşlu telefonlardaki yılan oyununun tarayıcıda çalışan küçük bir yeniden yapımı:
yeşil LCD ekran, iri pikseller, kare dalga bipler. Tek sayfa, dış bağımlılık yok,
internetsiz de çalışır. Telefonun gövdesi de dahil her şey kodla çizildi.

Canlı: https://coskungulcicek.github.io/yilan/ (GitHub Pages açıldığında çalışır)

### Nasıl oynanır

| | Klavye | Telefon tuşları | Dokunmatik |
|---|---|---|---|
| Yön | Ok tuşları, WASD, 2 4 6 8 | 2 4 6 8 | Ekranda kaydır |
| Başlat / duraklat | 5, Boşluk, Enter, P | 5 ya da orta tuş | Menüde ekrana dokun |
| Menü | 0, Esc | 0 ya da sol tuş | |
| Duvar aç / kapa | `*` | `*` | |
| Ses aç / kapa | `#`, M | `#` ya da sağ tuş | |

- Her yem 5 puan. Yılan uzadıkça hızlanır.
- Her 5 yemde bir, kısa süreliğine bonus bir böcek çıkar; ne kadar çabuk yersen o kadar çok puan.
- Duvarlar kapalıyken (noktalı çerçeve) kenardan çıkıp karşıdan girersin; açıkken (düz çerçeve) kenara çarpmak oyunu bitirir.
- Rekor her mod için ayrı, tarayıcıda (localStorage) saklanır.
- Arayüz Türkçe; sağ üstteki **EN** düğmesi İngilizceye çevirir.

### Yerelde çalıştırma

`index.html` dosyasını tarayıcıda açman yeterli. İstersen küçük bir sunucuyla:

```sh
python3 -m http.server
# http://localhost:8000
```

GitHub Pages için: Settings → Pages → Deploy from a branch → `main` / `(root)`.

`tools/check.py`, oyunu Playwright ile başsız Chrome'da açıp birkaç saniye oynayan ve ekran görüntüsü alan küçük bir test betiği.

---

## English

A small browser remake of the Snake game from old keypad phones: green LCD, chunky
pixels, square-wave beeps. One page, no dependencies, works offline. Everything,
including the phone itself, is drawn in code.

Live: https://coskungulcicek.github.io/yilan/ (works once GitHub Pages is enabled)

### How to play

| | Keyboard | Phone keys | Touch |
|---|---|---|---|
| Move | Arrow keys, WASD, 2 4 6 8 | 2 4 6 8 | Swipe on the screen |
| Start / pause | 5, Space, Enter, P | 5 or the middle key | Tap the screen in the menu |
| Menu | 0, Esc | 0 or the left key | |
| Walls on / off | `*` | `*` | |
| Sound on / off | `#`, M | `#` or the right key | |

- Each food is 5 points. The snake speeds up as it grows.
- Every 5 foods a bonus bug shows up for a short while; the sooner you catch it, the more it is worth.
- With walls off (dotted border) you wrap around the edges; with walls on (solid border) hitting the edge ends the game.
- The best score is kept per mode in the browser (localStorage).
- The UI is in Turkish; the **EN** button at the top right switches to English.

### Run locally

Just open `index.html` in a browser, or serve the folder:

```sh
python3 -m http.server
# http://localhost:8000
```

For GitHub Pages: Settings → Pages → Deploy from a branch → `main` / `(root)`.

`tools/check.py` is a small test script that opens the game in headless Chrome with Playwright, plays it for a few seconds and takes screenshots.

---

[MIT](LICENSE) · [Coşkun Gülçiçek](https://coskungulcicek.com)
