# Mimari

mmscalidraw, Excalidraw'ın kendisi ve ona eklenen modüllerdir. Upstream güncellemeleri her gün otomatik alınır. Bu yüzden `packages/` değişmez; eklenen her şey `excalidraw-app/modules.tsx` üzerinden bağlanır.

Etiketler: **VAR** çalışıyor · **KARAR** bu yönde yapılacak · **DENEY** önce ölçülecek.

## Bugün ne var

| Alan | Durum | Sınırı |
| --- | --- | --- |
| Editör, araçlar, geçmiş, seçim | VAR (Excalidraw) |  |
| HTML/SVG simülasyon | VAR, `simulations/` | Yalıtılmış iframe |
| Sayfa görünümü, PDF içe/dışa aktarma | VAR, `pages/` | Her sayfa 2x JPEG resim olarak sahneye konur. Metin yok, büyük kitapta bellek ve depolama taşar |
| Kalem türleri, favoriler, kalem düğmesiyle silgi | VAR, `pens/`, `penButton.ts` | Kısmi silgi yok |
| Bekletince şekle dönüştürme | VAR, `shapes/` |  |
| Ortak çizim, MCP | VAR, `server/` | Tek çizim |
| Kayıt | VAR (Excalidraw) | **Tek çizim**, `localStorage` (~5 MB), resimler IndexedDB'de |

### Teknik borç

1. `LocalData.clearObsoleteFiles`, ekrandaki çizimde olmayan ve bir gündür kullanılmayan resimleri siler. Birden çok belgede bu, **öbür belgelerin resimlerini silmek** demektir. Çoklu belgeden önce değişmek zorunda.
2. Sayfa düzeni belgede değil, cihaz ayarında (`mms-pages`) tutulur ve sahneden türetilir. Sayfa silme, sıralama ve döndürme bu yüzden yapılamaz.
3. Android ekranı baştan kurarsa (tema paketi değişimi) sayfa yeniden yüklenir; o an süren PDF aktarımı kaybolur. `opensPdf` cihaz testi bu yüzden ara sıra düşer.
4. Kayıt 300 ms gecikmelidir ve sekme gizliyken durur. Çökmede son değişiklikler kaybolabilir.

## Belge modeli — KARAR

Üç tür, tek editör. Tür yalnızca sayfa geometrisini, arka planı ve gezinmeyi belirler.

```ts
type DocumentMeta = {
  id: string;
  type: "canvas" | "paged" | "pdf";
  title: string;
  folderId: string | null;
  favorite: boolean;
  trashedAt: number | null;
  createdAt: number;
  updatedAt: number;
  openedAt: number;
  rev: number; // ileride senkronizasyon için
  view: { scrollX: number; scrollY: number; zoom: number; pageId?: string };
};

type PageRecord = {
  id: string;
  width: number;
  height: number;
  rotation: 0 | 90 | 180 | 270;
  background:
    | { kind: "paper"; paper: "plain" | "ruled" | "grid" | "dots" }
    | { kind: "pdf"; assetId: string; page: number };
};
```

- Kayıt, sahnede kilitli ve görünmez bir çizgi nesnesidir (`customData.mmsPage`, `pages/record.ts`). Bu yüzden geri alma, yedek ve ortak çizim sayfalar için de kendiliğinden çalışır. Sayfanın yeri ve boyu nesnenindir.
- Sayfa işlemleri `pages/arrange.ts` içindedir: üstündekiler sayfayla gider, sonuç tek geri alma adımıdır.
- Ortak çizimde PDF odanın dosya deposundan, 4 MB'lık şifreli parçalarla gider (`room/pdfs.ts`). Oturum dışında PDF cihazdan çıkmaz.
- PDF ve boş sayfa aynı listede durur, bu yüzden karışabilirler.
- PDF sayfası artık sahnede bir resim değildir: kâğıdın arka planıdır ve görünürken orijinal dosyadan çizilir.
- Eski çizimdeki `mmsPage` resimleri çalışmaya devam eder.

## Depolama — KARAR

`DocumentStore` arayüzü; altında iki bağdaştırıcı.

| Veri | Yer | Neden |
| --- | --- | --- |
| Belge listesi, klasörler, sayfa listesi, sahne | IndexedDB | Tek işlemde ya hepsi ya hiçbiri yazılır |
| Orijinal PDF ve resimler | OPFS, olmazsa IndexedDB'de Blob | Bir kez yazılır, hiç değişmez; belgeyi kaydetmek PDF'yi yeniden yazmaz |
| Küçük resimler | IndexedDB | Silinse de yeniden üretilir |
| Yedek | Kullanıcının seçtiği dosya (`.mmsbackup`, zip) | Tarayıcı silse de elde kalır |

- **Kalıcılık:** `navigator.storage.persist()` istenir. Reddedilirse kullanıcıya yedek hatırlatılır. Safari, yedi gün kullanılmayan sitenin verisini silebilir ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)).
- **Çökme:** sahne en geç 500 ms'de ve sayfa gizlenirken yazılır. Son sağlam sürüm, yenisi yazılıp doğrulanana kadar silinmez.
- **Kota dolarsa:** kayıt sessizce kaybolmaz; uyarı ve dışa aktarma çıkar.
- **Temizlik:** bir dosya, çöptekiler dahil hiçbir belge ona bağlı değilse silinir.
- **Android:** WebView'in kendi alanı uygulamaya özeldir. Yedekler Android dosya seçicisiyle dışarı yazılır. Kalıcılığı cihazda ölçülecek (DENEY).
- **Göç:** bugünkü çizim ilk açılışta "Çizimim" adlı belgeye kopyalanır; eskisi silinmez.
- **Senkronizasyon yok.** `rev`, sabit kimlikler ve arayüz onu ileride mümkün kılar.

Excalidraw'ın `data/LocalData` ve `data/localStorage` dosyaları, bugün `data/firebase` için yapıldığı gibi derlemede bizimkilerle değiştirilir.

## Büyük PDF — KARAR + DENEY

- Yalnızca görünen sayfalar ve birer komşusu çizilir; gerisi bellekten çıkar.
- pdf.js bir worker'da çalışır. Dosya parça parça okunur, tamamı belleğe alınmaz.
- Önce düşük çözünürlük, durunca o yakınlaştırmaya uygun keskin parça.
- Bellek bütçesi sabittir; en uzun süredir görülmeyen sayfa atılır.
- Ölçüm (GitHub'ın bilgisayarı, Chrome; metin ve çizgiden oluşan üretilmiş PDF; **tablet değil**): 300 sayfa 0,6–0,9 s, 1000 sayfa 1,0–1,5 s'de açıldı. 6 saniyelik kaydırmada kare süresinin ortancası ve %95'i 17 ms. Aynı anda 3 sayfa ve en çok 19 milyon piksel tutuldu.
- DENEY: aynısı Tab S9'da ve taranmış PDF'lerle. Hedefler ondan sonra konur.
- DENEY: binlerce sayfada binlerce çizgi tek sahnede akmazsa, sahnede yalnız yakın sayfaların çizgileri tutulur. Kayıt sayfa başına olduğu için bu sonradan eklenebilir.

## Fizik — KARAR + DENEY

Kurallar gerçek Excalidraw nesnelerinindir. Oynarken nesneler düzenleyicide gizlenir, resimleri onun üstündeki bir tuvalde döner; böylece hiçbir kare belgeye, geri almaya, kayda ya da ortak çizime girmez.

- Seçilen çizimden sahne kendiliğinden kurulur (`physics/scene.ts`): daire ve kutu düşer; ucu birine bakan çizgi çubuk, zikzak olan yaydır; öbür çizgiler, yassı kutular ve kilitli nesneler yerinde durur.
- Kurallar (hareketli/sabit/çubuk/yay, ağırlık, zıplama, sürtünme, sertlik) nesnenin `customData.physics` alanında durur. Belgeyle kaydedilir, eski Excalidraw'da bozulmaz. Okurken yalnız bilinen alanlar, sınırları içinde sayılır (`physics/rules.ts`).
- Yerçekimi de her hareketli nesnenin kuralıdır; arayüz hepsine birden yazar.
- Oynatma sırasında belge değişmez. Duraklatınca nesneler yerinde kalır; sıfırlayınca başlangıca döner.
- `setElementRenderOverrides` belgeye, geçmişe ve kayda dokunmadan nesne kaydırır ve gizler, **ama döndüremez**. Onunla gizlenir, dönüş ayrı tuvalde çizilir. Bedeli: oynarken nesne, üstünde duran öbür çizimlerin de önünde görünür.
- Birim: 100 tuval birimi = 1 metre, sahne başına değiştirilebilir. Y aşağı doğrudur.
- Sabit adım, kareler arası ara değer. Sekme gizlenince durur.
- Motor bir arayüzün arkasındadır. Optik ve devreler aynı "sahne + kural + çalışma zamanı" yapısına ayrı bir çalıştırıcı olarak girer.

### Motor karşılaştırması

1 m ip, 60°'den bırakılan sürtünmesiz sarkaç, 60 saniye sonra kalan enerji (doğrusu %100). Node 22, geliştirme telefonunda ölçüldü. Tek nesneyledir; kalabalık sahne ölçülmedi.

| Kare başına adım | Matter 0.20 | Planck 1.5 | Rapier 0.21 |
| ---------------- | ----------- | ---------- | ----------- |
| 1                | %0          | %22        | %53         |
| 4                | %11         | %53        | %82         |
| 16               | %55         | %82        | %95         |
| 16 adımın süresi | 0,03 ms     | 0,06 ms    | 0,34 ms     |
| Paket (gzip)     | 26 KB       | 55 KB      | 630 KB      |
| Lisans           | MIT         | MIT        | Apache-2.0  |

**Planck** seçildi: gerçek menteşe, çubuk, ip ve yay bağlantıları var, küçük, saf JavaScript. Matter'ın bağlantıları yay gibidir ve en çok enerjiyi o kaybeder. Newton beşiğinde Planck ve Matter hareketi son topa aktardı; Rapier varsayılan ayarlarla toplara dağıttı. Doğruluk yetmezse arayüz sayesinde Rapier'e geçilebilir.

### Bilinen sonuçlarla karşılaştırma

Karede 16 adımla, Node 22'de, Tab S9'da ölçüldü. Birim testleri bunları sınar.

| Düzen | Sonuç |
| --- | --- |
| Sarkacın süresi, 60° | Formülden %0,2 kısa |
| Sarkacın genliği, 30 saniye sonra | %98 |
| 20° eğimde yuvarlanan top, 1 saniye | Formülden %0,1 kısa |
| Yayın süresi | Formülden %0,03 kısa |
| Newton beşiği, 5 top, 40° | Son top %95'ine çıkıyor, ortadakiler %1'den az oynuyor |
| Yataydan bırakılan çift sarkaç | 10 saniyede enerjinin %16'sı kayboluyor |

## Davranışlar — KARAR

Olay → koşul → eylem listesi, veri olarak saklanır. Kod çalıştırılmaz: izinli olay ve eylemler sabit bir listedir, şemaya uymayan kural yok sayılır. Zincirleme tetikleme yoktur: dokunma ya da bırakma eylemleri bir kez yapar, eylem başka eylemi tetiklemez.

İlk sürüm (`behaviors/`): sürükleme, doğru yere oturma, yanlış yerden geri dönme, dokununca göster/gizle/kaydır/baştan başlat, aşama bitince görünme. `customData.behavior` alanında durur ve etkileşim modunda çalışır; oynarken belge değişmez. Renk ve metin değiştirme yok, çünkü `setElementRenderOverrides` yalnız kaydırır ve soldurur: iki hâlini çizip birini gösterip öbürünü gizlemek aynı işi görür. Kopyalanan bir parça, asıl parçanın yerini gösterir.

## MCP — KARAR

- Yapay zekânın eklediği her şey düzenlenebilir ve silinebilir olur.
- Bir araç çağrısı tek değişikliktir: ya tamamı uygulanır ya hiçbiri.
- Fizik araçları kuralı yazar; simülasyon cihazda çalışır.
- Bağlantı yalnızca kullanıcının paylaştığı belgeyi görür. Diğer belgelerin adları dahil hiçbir şeyi görmez; klasör paylaşımı ayrı ve açık bir izindir.

## Güvenlik

İçe aktarılan HTML ve JavaScript güvenilmezdir: `sandbox="allow-scripts"`, aynı kaynak yok, ağ kapalı. Uygulamanın CSP'si yoktur; simülasyonun kendi çerçevesini başka adrese götürmesi ve WebRTC açıktır. Tam yalıtım iddia edilmez.
