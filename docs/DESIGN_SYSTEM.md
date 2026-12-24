# Tasarım sistemi

Kendi renk ve ölçü ailemiz yoktur: Excalidraw'ın değişkenleri kullanılır (`packages/excalidraw/css/theme.scss`). Böylece koyu tema ve upstream değişiklikleri kendiliğinden gelir. Buradaki adlar dışında bir renk ya da gölge yazmak için neden gerekir.

## Renk

| Anlam | Değişken |
| --- | --- |
| Panel, ada | `--island-bg-color`, `--popup-bg-color` |
| Yazı ve ikon | `--color-on-surface`, ikincil: `--color-gray-60` |
| Seçili | arka plan `--color-surface-primary-container`, üstü `--color-on-primary-container` |
| Üzerine gelince | `--button-hover-bg` |
| Ana eylem | `--color-primary`, `--color-primary-darker` |
| Çizgi, ayraç | `--default-border-color` |
| Tehlikeli eylem | `--color-danger`, `--color-danger-darker` |
| Pasif | `--color-disabled` |

Kâğıt, kalem ve bant renkleri çizime aittir, arayüz rengi değildir; düz yazılabilir. Sahnelerdeki okların renkleri `scenes/host.ts` içindeki `VECTOR` tablosundadır: hız mavi, ivme kırmızı, ağırlık gri, normal yeşil, sürtünme turuncu, net kuvvet mor.

## Ölçü

| Ne | Değer |
| --- | --- |
| Boşluk | `--space-factor` (0,25rem) katları: 0,25 · 0,5 · 0,75 · 1rem |
| Yazı | 0,75rem yardımcı · 0,875rem gövde · 1rem başlık; `--ui-font` |
| Köşe | `--border-radius-md` düğme içi · `--border-radius-lg` ada ve düğme |
| Gölge | `--shadow-island`; pencere için `--modal-shadow` |
| Düğme | `--default-button-size`; tablette 2,25rem |
| Dokunma alanı | parmakla kullanılan her şey en az 36 × 36 px, listede satır en az 44 px |
| İkon | 1,25rem, çizgi 1,5, Tabler biçimi, `currentColor` |

## Durumlar

- **Odak:** klavyeyle gelindiğinde `--color-brand-hover` çerçeve; `outline: none` tek başına kullanılmaz.
- **Seçili:** `aria-pressed` ya da `aria-expanded` ile birlikte; görünüm bu özniteliğe bağlanır.
- **Pasif:** `disabled`; yalnızca soluk göstermek yetmez.
- **Hareket:** 150–330 ms, `ease`; yalnızca `opacity` ve `transform`. `prefers-reduced-motion` açıkken hareket yok.

## Yerleşim

- Üst 68 px araç çubuğunundur (`scenes/place.ts`, `TOOLS`). Altındaki 46 px sahne çubuğu içindir (`HIGH`).
- Kontroller kullanıldıkları nesnenin yanında çıkar. Hamburger menüye yalnızca seyrek ayarlar girer.
- 730 px'ten dar ekranda paneller altta, tam genişliktedir; Excalidraw'ın telefon yerleşimi (`.excalidraw--mobile`) esas alınır.
- Sahnedeki kontroller çizimin parçasıdır ve onunla ölçeklenir; sahne çubuğu ekranda sabit boydadır.
