import type { Sample } from "./samples";

/** What the samples say, for those who don't read Turkish. */
export const IN_ENGLISH: Readonly<Record<string, string>> = {
  // chambers
  "Kanalın iki ucuna dokun: açılır.":
    "Tap both ends of the channel: they open.",
  "Sol: H₂ kesri": "Left: H₂",
  "Sağ: O₂ kesri": "Right: O₂",
  "Sol basınç": "Left pressure",
  "Sağ basınç": "Right pressure",
  "H₂ tanecikleri": "H₂ particles",
  // pouring
  "Açısal hız": "Angular velocity",
  "Cisim yoğunluğu": "Body density",
  "Kabın eğimi": "Tilt of the cup",
  "Batma oranı": "Submerged",
  "Yağın kütlesi": "Mass of the oil",
  "Dışarı taşan yağ": "Oil spilled out",
  // vessels
  "1. kabın hacmi": "Volume of the 1st",
  "2. kabın hacmi": "Volume of the 2nd",
  "1. kap": "1st vessel",
  "2. kap": "2nd vessel",
  Vana: "Valve",
  "Basınç (kPa) – zaman (s)": "Pressure (kPa) – time (s)",

  // what dissolves
  Karıştırma: "Stirring",
  "Potasyum nitrat": "Potassium nitrate",
  Derişim: "Concentration",
  Çözünürlük: "Solubility",
  Çökelti: "Precipitate",
  "g/100 g su – zaman (s)": "g/100 g of water – time (s)",

  // heat
  "Isıtıcı gücü": "Heater power",
  "Suyun kütlesi": "Mass of the water",
  "Kapağın kütlesi": "Mass of the lid",
  Kapak: "Lid",
  "Kalan su kütlesi": "Remaining water",
  "Çıkan buhar": "Steam that left",
  Yoğuşan: "Condensed",
  "Erime oranı": "Melted fraction",
  "Buhar oranı": "Vapour fraction",
  "Sıcaklık (°C) – zaman (s)": "Temperature (°C) – time (s)",
  "Bakırın sıcaklığı": "Copper at the start",
  "Bakırın kütlesi": "Mass of the copper",
  Bakır: "Copper",
  Su: "Water",
  // forces
  Tahta: "Wood",
  Buz: "Ice",
  Sıvı: "Liquid",
  "Kaldırma kuvveti": "Buoyancy",
  "Sol kütle (1 m)": "Left mass (1 m)",
  "Sağ kütle (2 m)": "Right mass (2 m)",
  Eğim: "Tilt",
  // the inclined plane
  "Eğim açısı": "Slope angle",
  "Statik sürtünme": "Static friction",
  "Kinetik sürtünme": "Kinetic friction",
  Kütle: "Mass",
  "Yer çekimi ivmesi": "Gravity",
  "İlk hız": "Initial velocity",
  "Simülasyon hızı": "Playing speed",
  Sürtünme: "Friction",
  "Ağırlık vektörü": "Weight vector",
  "Normal kuvvet": "Normal force",
  "Sürtünme kuvveti": "Friction force",
  "Net kuvvet": "Net force",
  "Hız vektörü": "Velocity vector",
  "İvme vektörü": "Acceleration vector",
  "Kuvvet bileşenleri": "Force components",
  "Yörünge izi": "Trajectory",
  Hız: "Speed",
  İvme: "Acceleration",
  "Kinetik E.": "Kinetic E.",
  "Potansiyel E.": "Potential E.",
  "Alınan yol": "Distance",
  "Hız (m/s) – zaman (s)": "Speed (m/s) – time (s)",

  // the planets
  "Gezegenleri Güneş'e yakın olandan\nbaşlayarak yörüngelerine sürükle.":
    "Drag the planets to their orbits,\nthe nearest to the Sun first.",
  Dünya: "Earth",
  Merkür: "Mercury",
  Venüs: "Venus",
  "Harika! Üçü de yörüngesinde.": "Well done! All three are in orbit.",

  // the circle
  "Yarıçap r": "Radius r",
  "Açısal hız ω": "Angular speed ω",
  "Başlangıç açısı θ₀": "Initial angle θ₀",
  "Açısal konum": "Angular position",
  "Merkez, yatay": "Centre, across",
  "Merkez, düşey": "Centre, down",
  "x ve y (m) – zaman (s)": "x and y (m) – time (s)",
  "Merkezdeki siyah noktayı sürükle.": "Drag the black dot in the centre.",

  // motor and gears
  "Motor hızı": "Motor speed",
  "En büyük tork": "Largest torque",
  "Sürtünme torku": "Friction torque",
  "Küçük dişli": "Small gear",
  "Büyük dişli": "Large gear",
  "Motorun torku": "Motor torque",
  "Büyük dişliye 4 N·m'den fazla\nsürtünme ver: motor yetmez.":
    "Give the large gear a friction\nabove 4 N·m: the motor stalls.",

  // a circuit
  "Pil gerilimi": "Battery voltage",
  "1. lambanın direnci": "Lamp 1",
  "2. lambanın direnci": "Lamp 2",
  "Toplam akım": "Total current",
  "1. lambanın gücü": "Power of lamp 1",
  "2. lambanın gücü": "Power of lamp 2",
  "Anahtarlara dokun:\naçılıp kapanırlar.":
    "Tap the switches\nto open or close them.",

  // coils
  "Sarım sayısı": "Turns",
  "Bobinin gerilimi (V) – zaman (s)": "Coil voltage (V) – time (s)",
  "Anahtarı aç: mıknatısı\nfrenleyen kalmaz.":
    "Open the switch: nothing\nslows the magnet then.",

  // magnets
  "Manyetik moment": "Magnetic moment",
  "Sağ pusulada B": "B on the right",
  "Mıknatısı tutup çevir:\npusulalar ona uyar.":
    "Take the magnet and turn it:\nthe compasses follow.",
  "Dışarı akan akım": "Current, outwards",
  "Pusulalarda B": "B around it",

  // a throw
  "Konum ve hız": "Position and velocity",

  // gases
  "Kap genişliği": "Vessel width",
  "Çeper (0: yalıtık)": "Sides (0: insulated)",
  "Tanecik sayısı": "Particles",
  Basınç: "Pressure",
  Sıcaklık: "Temperature",
  "N·k·T/V": "N·k·T/V",
  "Ortadaki bölmeye dokun: açılır.": "Tap the wall in the middle: it opens.",
  "Soldaki sıcaklık": "Left side",
  "Sağdaki sıcaklık": "Right side",
  "Soldaki tanecik": "Count, left",

  // charges
  "Manyetik alan": "Magnetic field",
  "Elektrik alan, yukarı": "Electric field up",
  Hızı: "Its speed",
  "Kinetik enerji": "Kinetic energy",
  "1. yük": "Charge 1",
  "2. yük": "Charge 2",
  "2. yükte E": "E at charge 2",
  "2. yükte V": "V at charge 2",

  // waves
  "Dalga alanı": "Wave field",
  "Genlik A": "Amplitude A",
  "Frekans f": "Frequency f",
  "Dalga hızı v": "Wave speed v",
  "Faz farkı": "Phase difference",
  "Düğüm ve karınları göster": "Show nodes and antinodes",
  "Faz 2πft": "Phase 2πft",
  "Probdaki dalga": "At the probe",
  "Probdaki genlik": "Amplitude there",
  "Yol farkı / λ": "Path diff. / λ",
  "1. kaynak, yatay": "Source 1, across",
  "1. kaynak, düşey": "Source 1, down",
  "2. kaynak, yatay": "Source 2, across",
  "2. kaynak, düşey": "Source 2, down",
  "Prob, yatay": "Probe, across",
  "Prob, düşey": "Probe, down",
  "Sarı kaynakları ve yeşil probu sürükle.":
    "Drag the yellow sources and the green probe.",
  Frekans: "Frequency",
  Genlik: "Amplitude",
  "Sürücü genliği": "Drive amplitude",
  "Sönüm katsayısı": "Damping",
  "Dalga hızı": "Wave speed",
  "Sağ uç sabit: dalga ters döner.\nFrekansı değiştir, durağan dalgayı bul.":
    "The right end is fixed: waves come back\nupside down. Change the frequency to\nfind a standing wave.",
  "İkinci yarığı kapat": "Close the second slit",
  "Dalga boyu": "Wavelength",
  "Ölçüm genliği": "Amplitude there",
  "Oynat, sonra yeşil\nölçeri sürükle.": "Play, then drag\nthe green gauge.",

  // light
  "Odak uzaklığı f": "Focal length f",
  "Işın sayısı": "Rays",
  "Cisim uzaklığı": "Object distance",
  "Görüntü uzaklığı": "Image distance",
  Büyütme: "Magnification",
  "Oku ve merceği sürükle.\nHalka: sanal görüntü.":
    "Drag the arrow and the lens.\nRing: a virtual image.",
  "Gelme açısı": "Angle of incidence",
  "Üstteki ortam n₁": "Medium above n₁",
  "Alttaki ortam n₂": "Medium below n₂",
  "Sapma açısı": "Deviation",
  "Kritik açı": "Critical angle",
  "n₁ > n₂ iken açıyı büyüt:\nışık geri döner.":
    "With n₁ > n₂ raise the angle:\nthe light turns back.",
  "Kırılma indisi n": "Refractive index n",
  "Abbe sayısı": "Abbe number",
  "Lambanın açısı": "Angle of the lamp",
  "Lambayı, prizmayı ve\nperdeyi sürükle.":
    "Drag the lamp, the prism\nand the screen.",

  // DNA, RNA and proteins
  Helikaz: "Helicase",
  Ligaz: "Ligase",
  "Turuncu kenar: yeni nükleotit": "Orange edge: a new nucleotide",
  "Primaz, öncüler ve DNA polimeraz çizilmemiştir.":
    "Primase, primers and DNA polymerase are not drawn.",
  "Sarmal açılır; kesintisiz zincir uzar":
    "The helix opens; the leading strand grows",
  "Birinci Okazaki parçası": "The first Okazaki fragment",
  "Çatal ilerler": "The fork moves on",
  "İkinci Okazaki parçası": "The second Okazaki fragment",
  "Ligaz parçaları birleştirir": "Ligase joins the fragments",
  "İki DNA: her birinin bir zinciri eski, biri yeni":
    "Two DNAs: each has one old strand and one new",
  "5′ kalıp": "5′ template",
  "RNA polimeraz": "RNA polymerase",
  "A–U, T–A, G–C, C–G eşleşir: RNA'da T yerine U vardır.":
    "A–U, T–A, G–C, C–G pair: RNA has U in place of T.",
  "RNA polimeraz bağlanır": "RNA polymerase binds",
  "Kalıp zincir okunur, mRNA 5′ → 3′ uzar":
    "The template is read, mRNA grows 5′ → 3′",
  "mRNA ayrılır, DNA kapanır": "mRNA leaves, the DNA closes",
  Ribozom: "Ribosome",
  "Salınma faktörü": "Release factor",
  "tRNA'nın antikodonu, mRNA'nın kodonuyla eşleşir.":
    "The anticodon of the tRNA pairs with the codon of the mRNA.",
  "Başlama: AUG kodonuna Met taşıyan tRNA gelir":
    "Initiation: a tRNA with Met comes to the codon AUG",
  "Uzama: Pro gelir, peptit bağı kurulur":
    "Elongation: Pro comes, a peptide bond forms",
  "Uzama: Glu gelir, zincir uzar": "Elongation: Glu comes, the chain grows",
  "Sonlanma: UAG dur kodonu, protein ayrılır":
    "Termination: the stop codon UAG, the protein leaves",
};

export const inEnglish = (sample: Sample): Sample => {
  const say = (text: string) => IN_ENGLISH[text] ?? text;
  return {
    ...sample,
    things: sample.things.map((thing) => ({
      ...thing,
      ...(thing.text && { text: say(thing.text) }),
      ...(thing.control?.label && {
        control: { ...thing.control, label: say(thing.control.label) },
      }),
    })),
    stages: sample.stages?.map((stage) => ({
      ...stage,
      name: say(stage.name),
    })),
  };
};
