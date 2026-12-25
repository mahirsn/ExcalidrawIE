# Mimari

mmscalidraw, Excalidraw'ın kendisi ve ona eklenen modüllerdir. Upstream güncellemeleri her gün otomatik alınır, `upstream` dalında bütün testlerden geçerse yayınlanır; geçmezse bir GitHub kaydı açılır. Bu yüzden `packages/` değişmez; eklenen her şey `excalidraw-app/modules.tsx` üzerinden bağlanır.

Etiketler: **VAR** çalışıyor · **KARAR** bu yönde yapılacak · **DENEY** önce ölçülecek.

## Bugün ne var

| Alan | Durum | Sınırı |
| --- | --- | --- |
| Editör, araçlar, geçmiş, seçim | VAR (Excalidraw) |  |
| HTML/SVG simülasyon | VAR, `simulations/` | Yalıtılmış iframe |
| Ana ekran, birden çok belge, yedek | VAR, `documents/` | Yalnızca bu cihazda |
| Sayfalar ve PDF | VAR, `pages/` | PDF özgün dosyadan çizilir; parolalı PDF açılmaz |
| Kalemler, bant, lazer | VAR, `pens/`, `penButton.ts` | Gerçek S Pen'le ölçülmedi |
| Silgi: bütün çizgi veya dokunduğu yer | VAR, `eraser/` | Alan silgisi yazıyı ve resmi kesmez; dolu şeklin ortasında açılan delik kenara ince bir çizgiyle bağlanır |
| Bekletince şekle dönüştürme | VAR, `shapes/` |  |
| Yazma alanı, yazıdaki bağlantılar | VAR, `writingPad/`, `links/` |  |
| Ses kaydı | VAR, `voice/` | Ortak çizimde paylaşılmaz |
| Fizik ve davranışlar | VAR, `physics/`, `behaviors/` | En çok 80 nesne |
| Madde: su, element ya da kullanıcının kendi maddesi | VAR, `matter/` | Hareket, ışık ve ısı aynı kayıttan okur; hiçbir kod maddeyi adıyla sormaz |
| Çözünme, doygunluk, çökelme | VAR, `matter/dissolve.ts`, `matter/solutions.ts` | Kütle korunur; çözünenler birbirini etkilemez |
| Gaz kapları, borular, vanalar | VAR, `vessels/` | İdeal gaz, duvar sıcaklığı sabit; sıvı akmaz |
| Kalıcı sahneler ve kontroller | VAR, `scenes/` | Bir sahnede en çok 1000 parça |
| Ortak çizim, MCP | VAR, `server/` | 180 gün açılmayan oda silinir, sınır 5 GB |

### Teknik borç

1. v0.45.0'dan önce çizilmiş kesik çizgilerin aralıkları kalınlıkla değişmez: hangi çizgiden kesildikleri yazılı değildir.
2. Cihaz uykudayken ajanın yaptığı geri al sırasına girmez; ajan kendisi geri alabilir.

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
- Her cihazın ajan adresi birdir ve değişmez; hangi notu göstereceğini kullanıcı uygulamada seçer, aynı anda yalnızca biri açıktır (`agents/own.ts`). Odaya giden öğeler hep tuval sırasında gönderilir: karışık gelirse uygulama onları sessizce yeniden numaralar ve sonraki değişiklikler kaybolabilir.
- Bağlantı yalnızca kullanıcının paylaştığı belgeyi görür. Diğer belgelerin adları dahil hiçbir şeyi görmez; klasör paylaşımı ayrı ve açık bir izindir.

## Güvenlik

İçe aktarılan HTML ve JavaScript güvenilmezdir: `sandbox="allow-scripts"`, aynı kaynak yok, ağ kapalı. Uygulamanın CSP'si yoktur; simülasyonun kendi çerçevesini başka adrese götürmesi ve WebRTC açıktır. Tam yalıtım iddia edilmez.

## Sahneler ve kontroller (`scenes/`)

- Sahne, çerçevenin `customData.scene` alanındaki sürümlü tanımdır; parçaları `customData.scenePart` ile bilinir. Oynarken belgeye, geçmişe ve MCP sürümüne hiçbir şey yazılmaz: hareket `renderOverrides` ve ayrı bir tuval katmanıyla gösterilir.
- Zaman 1/120 s'lik adımlarla ilerler (`player.ts`). Motor her adımı 8'e, 12'den çok cisim varsa 4'e böler. Ekranın hızı sonucu değiştirmez; ekrandan uzak kalan süre atlanır.
- Birimler: 100 tuval birimi = 1 m, kg, s, N. y yukarı doğru artar; ekran yönüne yalnızca sınırda çevrilir.
- `mass` kilogramdır. Verilmezse kütle = alan (m²) × `weight`; `weight` yani "ağırlık" çizilen büyüklüğe göre yoğunluktur, newton değildir. İkisi de varsa `mass` geçerlidir.
- İki yüzeyin sürtünmesi √(a·b) alınır; yalnız biri verilmişse o, hiçbiri verilmemişse 0,5 geçerlidir. Zıplamada büyük olan geçerlidir.
- Çarpışan cisimler arasında en çok 3 mm'lik bir temas payı kalır; enerji karşılaştırmaları ilk adımdan sonra yapılır.
- Sürekli çarpışma denetimi az cisimli sahnelerde hep açıktır; 12'den çok cisimde yalnızca bir cisim bir alt adımda yarıçapının dörtte birinden çok yol alırken açılır.
- Kontroller (`controls.ts`) sıradan şekillerdir; bağları `customData.control.bindings` içinde kalıcı kimlikle durur ve kopyalanınca yeniden eşlenir. Bağlanabilen özellikler tek kayıttadır (`properties.ts`). Formülleri `expression.ts` okur; kod çalıştırılmaz.
- "Başa dön" yerleri, hızları, zamanı, izleri, grafikleri ve adımları geri alır, kontrollerin değerine dokunmaz. "Varsayılanlar" kontrolleri de ilk değerine döndürür. Açı, uzunluk ve başlangıç hızı gibi özellikler değişince sahne başa döner; sürtünme, kütle ve yerçekimi oynarken değişir.
- Alan (`field`) formülünü her karede küçük bir resme boyar; çözünürlüğü kare başına 5 ms'lik bütçeye göre kendisi ayarlar.
- Kabul testleri: `scenes.test.ts` (10–15), `chains.test.ts` (01–06), `session.test.ts` (kontroller ve 07–09), `e2e/sceneAgents.mjs`, `e2e/controls.mjs`, `e2e/samples.mjs`. MCP sunucusunun sahne modeli `server/mcp` içinde `npm run build` ile derlenir.
- Katmanlar, canlı test ve yeni çözücü ekleme kuralları `SIMULATION_ARCHITECTURE.md`'dedir; neyin hesaplandığı `ENGINE_CAPABILITIES.md`, ölçümler `SCIENTIFIC_VALIDATION.md`.
- Bir testin `outcome` alanı sonucu söyler: `passed` yalnızca `expect` ile verilen değerler tuttuğunda gelir, beklenti yoksa `measured` olur. Yalnız HTML içeren sahne `unsupported_mechanism` döner.
- Atış hızı (`startSpeed`) çizilen yönü korur; yön `startAngle` ile ayrıca değişir.
- Her şeyden 500 m uzaklaşan gövde durdurulur ve `gone` ile bildirilir; başa dönünce yerine gelir.
- Boş kalan bölge öğesi (`exc-region-item`) kabıyla birlikte gizlenmelidir. Yalnız içi gizlenirse Excalidraw'ın çubuğu bazı genişliklerde onu sonsuza kadar açıp kapatır ve uygulama çöker (`e2e/widths.mjs`).
