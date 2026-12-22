// Témata a fakta. Každé téma je jedna mapa se dvěma osami.
// Položka: [název, hodnota na ose X, hodnota na ose Y]
// Osa: min, max, ticks (popsané hodnoty), log (logaritmická), fmt (zápis hodnoty)

const num = (v, d = 0) =>
  v.toLocaleString('cs-CZ', { maximumFractionDigits: d, minimumFractionDigits: 0 });
const smart = (v) => num(v, v < 1 ? 2 : v < 10 ? 1 : 0);
// Zaokrouhlí na tři platné číslice, ať se na logaritmické ose nečtou zbytečné drobné.
const sig = (v) => {
  if (v <= 0) return v;
  const p = 10 ** (Math.floor(Math.log10(v)) - 2);
  return Math.round(v / p) * p;
};
const year = (v) => String(Math.round(v));
const unit = (u) => (v) => `${smart(v)} ${u}`;
const unitSig = (u) => (v) => `${smart(sig(v))} ${u}`;
const mmss = (v) => {
  const s = Math.round(v);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
const kg = (v) => (v < 1 ? `${smart(sig(v * 1000))} g` : v >= 1000 ? `${smart(sig(v / 1000))} t` : `${smart(sig(v))} kg`);
const age = (v) => {
  const n = Math.round(v);
  return `${n} ${n === 1 ? 'rok' : n < 5 ? 'roky' : 'let'}`;
};

export const THEMES = [
  {
    id: 'stavby', name: 'Stavby', ask: 'Kdy ji dokončili a kolik měří?',
    x: { label: 'rok dokončení', min: 1850, max: 2025, ticks: [1875, 1900, 1925, 1950, 1975, 2000], fmt: year },
    y: { label: 'výška', min: 25, max: 1000, log: true, ticks: [50, 100, 200, 400, 800], fmt: unit('m') },
    items: [
      ['Eiffelova věž', 1889, 330], ['Empire State Building (i s anténou)', 1931, 443], ['Burdž Chalífa', 2010, 828],
      ['Žižkovský vysílač', 1992, 216], ['Socha Svobody (i s podstavcem)', 1886, 93], ['CN Tower v Torontu', 1976, 553],
      ['Televizní věž v Berlíně', 1969, 368], ['Petronas Towers', 1998, 452], ['Taipei 101', 2004, 508],
      ['Věž s Big Benem', 1859, 96], ['Golden Gate Bridge', 1937, 227], ['Vysílač Ještěd', 1973, 94],
      ['The Shard v Londýně', 2012, 310], ['Petřínská rozhledna', 1891, 64], ['Viadukt Millau', 2004, 336],
      ['Kristus Spasitel v Riu (i s podstavcem)', 1931, 38], ['Opera v Sydney', 1973, 65], ['Shanghai Tower', 2015, 632],
      ['Atomium v Bruselu', 1958, 102], ['Space Needle v Seattlu', 1962, 184], ['Tokyo Skytree', 2012, 634],
      ['Moskevská věž Ostankino', 1967, 540], ['Hotel Burdž al-Arab', 1999, 321], ['Oblouk Gateway Arch', 1965, 192],
      ['London Eye', 2000, 135],
    ],
  },
  {
    id: 'zvirata', name: 'Zvířata', ask: 'Kolik váží dospělé zvíře a jak dlouho trvá březost?',
    x: { label: 'hmotnost dospělce', min: 0.01, max: 300000, log: true, ticks: [0.1, 1, 10, 100, 1000, 10000, 100000], fmt: kg },
    y: { label: 'délka březosti', min: 10, max: 1000, log: true, ticks: [20, 50, 100, 200, 400, 800], fmt: (v) => `${Math.round(v)} dní` },
    items: [
      ['Slon africký', 6000, 660], ['Plejtvák obrovský', 140000, 345], ['Člověk', 70, 280], ['Myš domácí', 0.02, 20],
      ['Křeček zlatý', 0.12, 16], ['Německý ovčák', 32, 63], ['Kočka domácí', 4, 65], ['Kůň', 500, 340],
      ['Kráva', 650, 283], ['Prase domácí', 200, 114], ['Ovce', 70, 150], ['Žirafa', 1000, 450],
      ['Velbloud jednohrbý', 500, 400], ['Lev', 180, 110], ['Králík divoký', 2, 31], ['Gorila', 140, 257],
      ['Šimpanz', 45, 230], ['Morče', 1, 65], ['Klokan rudý', 60, 33], ['Delfín skákavý', 250, 370],
      ['Nosorožec bílý', 2000, 490], ['Hroch', 1500, 240], ['Lama', 130, 350], ['Ježek', 0.8, 35],
      ['Veverka obecná', 0.3, 38], ['Tygr', 200, 105], ['Vlk', 40, 63], ['Kosatka', 4500, 515],
    ],
  },
  {
    id: 'filmy', name: 'Filmy', ask: 'Kdy měl premiéru a jak je dlouhý?',
    x: { label: 'rok premiéry', min: 1930, max: 2030, ticks: [1940, 1960, 1980, 2000, 2020], fmt: year },
    y: { label: 'délka filmu', min: 65, max: 250, ticks: [90, 120, 150, 180, 210, 240], fmt: unit('min') },
    items: [
      ['Titanic', 1997, 195], ['Pulp Fiction', 1994, 154], ['Kmotr', 1972, 175], ['Matrix', 1999, 136],
      ['Lví král (animovaný)', 1994, 88], ['Jurský park', 1993, 127], ['Star Wars: Nová naděje', 1977, 121],
      ['Avatar', 2009, 162], ['Avengers: Endgame', 2019, 181], ['Pán prstenů: Návrat krále', 2003, 201],
      ['Shrek', 2001, 90], ['Psycho', 1960, 109], ['Forrest Gump', 1994, 142], ['Sněhurka a sedm trpaslíků (Disney)', 1937, 83],
      ['Jih proti Severu', 1939, 238], ['Casablanca', 1942, 102], ['Vetřelec', 1979, 117], ['Terminátor 2', 1991, 137],
      ['Oppenheimer', 2023, 180], ['Barbie', 2023, 114], ['Toy Story', 1995, 81], ['Ben Hur (s Charltonem Hestonem)', 1959, 212],
      ['Kolja', 1996, 105], ['Pelíšky', 1999, 116], ['Počátek', 2010, 148], ['Čelisti', 1975, 124],
      ['Interstellar', 2014, 169], ['Joker', 2019, 122], ['Návrat do budoucnosti', 1985, 116], ['Sám doma', 1990, 103],
      ['Ledové království', 2013, 102], ['Parazit', 2019, 132], ['E.T. – Mimozemšťan', 1982, 115], ['Hledá se Nemo', 2003, 100],
      ['Duna (první díl od Villeneuva)', 2021, 155],
    ],
  },
  {
    id: 'osobnosti', name: 'Osobnosti', ask: 'Kdy se narodila tahle osobnost a kolika let se dožila?',
    x: { label: 'rok narození', min: 1300, max: 2000, ticks: [1400, 1500, 1600, 1700, 1800, 1900], fmt: year },
    y: { label: 'věk při úmrtí', min: 15, max: 105, ticks: [20, 40, 60, 80, 100], fmt: age },
    items: [
      ['Wolfgang Amadeus Mozart', 1756, 35], ['Albert Einstein', 1879, 76], ['Leonardo da Vinci', 1452, 67],
      ['Napoleon Bonaparte', 1769, 51], ['Karel IV.', 1316, 62], ['Marie Curie-Skłodowská', 1867, 66],
      ['Tomáš Garrigue Masaryk', 1850, 87], ['William Shakespeare', 1564, 52], ['Isaac Newton', 1643, 84],
      ['Franz Kafka', 1883, 40], ['Antonín Dvořák', 1841, 62], ['Bedřich Smetana', 1824, 60], ['Václav Havel', 1936, 75],
      ['Freddie Mercury', 1946, 45], ['Michael Jackson', 1958, 50], ['Elvis Presley', 1935, 42], ['Marilyn Monroe', 1926, 36],
      ['Pablo Picasso', 1881, 91], ['Vincent van Gogh', 1853, 37], ['Michelangelo', 1475, 88], ['Galileo Galilei', 1564, 77],
      ['Charles Darwin', 1809, 73], ['Nikola Tesla', 1856, 86], ['Jan Amos Komenský', 1592, 78], ['Marie Terezie', 1717, 63],
      ['Mahátma Gándhí', 1869, 78], ['Martin Luther King', 1929, 39], ['John F. Kennedy', 1917, 46],
      ['Královna Alžběta II.', 1926, 96], ['Winston Churchill', 1874, 90], ['Kurt Cobain', 1967, 27], ['Bob Marley', 1945, 36],
      ['Stephen Hawking', 1942, 76], ['Jurij Gagarin', 1934, 34], ['Ludwig van Beethoven', 1770, 56],
      ['Fryderyk Chopin', 1810, 39], ['Martin Luther', 1483, 62], ['Jindřich VIII.', 1491, 55], ['Ludvík XIV.', 1638, 76],
      ['Karel Čapek', 1890, 48], ['Rudolf II.', 1552, 59], ['Steve Jobs', 1955, 56], ['Princezna Diana', 1961, 36],
      ['Walt Disney', 1901, 65], ['Charlie Chaplin', 1889, 88], ['Coco Chanel', 1883, 87], ['Jaroslav Hašek', 1883, 39],
      ['Emil Zátopek', 1922, 78],
    ],
  },
  {
    id: 'dila', name: 'Objevy a díla', ask: 'Kdy to vzniklo a kolik bylo autorovi let?',
    x: { label: 'rok vzniku', min: 1780, max: 2030, ticks: [1800, 1850, 1900, 1950, 2000], fmt: year },
    y: { label: 'věk autora', min: 8, max: 70, ticks: [10, 20, 30, 40, 50, 60], fmt: age },
    items: [
      ['Speciální teorie relativity (Einstein)', 1905, 26], ['Patent na telefon (Bell)', 1876, 29],
      ['Objev penicilinu (Fleming)', 1928, 47], ['Dynamit (Nobel)', 1867, 33], ['Facebook (Zuckerberg)', 2004, 19],
      ['Microsoft (Bill Gates)', 1975, 19], ['První let letadla (Orville Wright)', 1903, 32],
      ['Kniha O původu druhů (Darwin)', 1859, 50], ['Edisonova žárovka', 1879, 32], ['Návrh webu WWW (Berners-Lee)', 1989, 33],
      ['První kniha o Harrym Potterovi (Rowlingová)', 1997, 31], ['Román Frankenstein (Mary Shelleyová)', 1818, 20],
      ['Hra R.U.R. (Karel Čapek)', 1920, 30], ['Měkké kontaktní čočky ze stavebnice Merkur (Wichterle)', 1961, 48],
      ['Skladba Vltava (Smetana)', 1874, 50], ['Novosvětská symfonie (Dvořák)', 1893, 51], ['Objev rentgenových paprsků (Röntgen)', 1895, 50],
      ['SpaceX (Elon Musk)', 2002, 30], ['Google (Larry Page)', 1998, 25], ['Linux (Linus Torvalds)', 1991, 21],
      ['První veřejná verze Minecraftu (Notch)', 2009, 29], ['Rubikova kostka (Ernő Rubik)', 1974, 29],
      ['Braillovo písmo (Louis Braille)', 1824, 15], ['První krok na Měsíci (Neil Armstrong)', 1969, 38],
      ['První let člověka do vesmíru (Gagarin)', 1961, 27], ['Představení iPhonu (Steve Jobs)', 2007, 51],
      ['Otevření Disneylandu (Walt Disney)', 1955, 53], ['Amazon (Jeff Bezos)', 1994, 30],
      ['První díl Pána prstenů (Tolkien)', 1954, 62], ['Kniha Hobit (Tolkien)', 1937, 45],
      ['Album Thriller (Michael Jackson)', 1982, 24], ['Devátá symfonie (Beethoven)', 1824, 53],
      ['Elektrická baterie (Volta)', 1800, 55], ['Ford Model T (Henry Ford)', 1908, 45],
    ],
  },
  {
    id: 'pisnicky', name: 'Písničky', ask: 'Kdy vyšla a jak je dlouhá?',
    x: { label: 'rok vydání', min: 1950, max: 2030, ticks: [1960, 1970, 1980, 1990, 2000, 2010, 2020], fmt: year },
    y: { label: 'délka', min: 90, max: 600, ticks: [120, 180, 240, 300, 360, 420, 480, 540], fmt: mmss },
    items: [
      ['Bohemian Rhapsody – Queen', 1975, 355], ['Stairway to Heaven – Led Zeppelin', 1971, 482], ['Yesterday – The Beatles', 1965, 125],
      ['Smells Like Teen Spirit – Nirvana', 1991, 301], ['Billie Jean – Michael Jackson', 1982, 294], ['Gangnam Style – PSY', 2012, 219],
      ['Hey Jude – The Beatles', 1968, 431], ['Despacito – Luis Fonsi', 2017, 229], ['Shape of You – Ed Sheeran', 2017, 234],
      ['Wonderwall – Oasis', 1995, 258], ['November Rain – Guns N’ Roses', 1991, 537], ['Nothing Else Matters – Metallica', 1991, 388],
      ['Hotel California – Eagles', 1976, 391], ['Imagine – John Lennon', 1971, 183], ['Blinding Lights – The Weeknd', 2019, 200],
      ['Bad Guy – Billie Eilish', 2019, 194], ['Rolling in the Deep – Adele', 2010, 228], ['Dancing Queen – ABBA', 1976, 231],
      ['Smoke on the Water – Deep Purple', 1972, 340], ['Sweet Child o’ Mine – Guns N’ Roses', 1987, 356],
      ['Lose Yourself – Eminem', 2002, 326], ['Numb – Linkin Park', 2003, 187], ['Zombie – The Cranberries', 1994, 306],
      ['Like a Rolling Stone – Bob Dylan', 1965, 369], ['Seven Nation Army – The White Stripes', 2003, 232],
      ['Poker Face – Lady Gaga', 2008, 237], ['Uptown Funk – Bruno Mars', 2014, 270], ['Viva la Vida – Coldplay', 2008, 242],
      ['Flowers – Miley Cyrus', 2023, 200], ['Espresso – Sabrina Carpenter', 2024, 175], ['Johnny B. Goode – Chuck Berry', 1958, 161],
      ['Rock Around the Clock – Bill Haley', 1954, 128],
    ],
  },
  {
    id: 'jidlo', name: 'Jídlo a pití', ask: 'Kolik má ve 100 gramech kalorií a cukru?',
    x: { label: 'energie ve 100 g', min: -50, max: 1000, ticks: [0, 200, 400, 600, 800], fmt: (v) => `${Math.max(0, Math.round(v))} kcal` },
    y: { label: 'cukry ve 100 g', min: -8, max: 108, ticks: [0, 20, 40, 60, 80, 100], fmt: (v) => `${num(Math.min(100, Math.max(0, v)), v < 10 ? 1 : 0)} g` },
    items: [
      ['Okurka', 15, 1.7], ['Nutella', 539, 56], ['Coca-Cola', 42, 10.6], ['Máslo', 740, 0.6], ['Med', 304, 82],
      ['Banán', 89, 12], ['Mléčná čokoláda', 535, 52], ['Kostkový cukr', 400, 100], ['Olivový olej', 884, 0],
      ['Kečup', 110, 22], ['Rozinky', 299, 59], ['Avokádo', 160, 0.7], ['Hranolky', 312, 0.3], ['Jahody', 32, 5],
      ['Hroznové víno', 69, 16], ['Parmazán', 400, 0], ['Vejce', 143, 0.4], ['Losos', 208, 0], ['Mandle', 579, 4.4],
      ['Datle medjool', 277, 66], ['Mrkev', 41, 4.7], ['Gumoví medvídci', 343, 46], ['Vodní meloun', 30, 6],
    ],
  },
  {
    id: 'prvky', name: 'Chemické prvky', ask: 'Jaké má protonové číslo a kdy taje?',
    x: { label: 'protonové číslo', min: -4, max: 104, ticks: [1, 20, 40, 60, 80, 100], fmt: (v) => String(Math.max(1, Math.round(v))) },
    y: { label: 'teplota tání', min: -400, max: 3700, ticks: [0, 500, 1000, 1500, 2000, 2500, 3000, 3500], fmt: (v) => `${num(Math.max(-273, v))} °C` },
    items: [
      ['Vodík', 1, -259], ['Helium', 2, -272], ['Lithium', 3, 181], ['Dusík', 7, -210], ['Kyslík', 8, -219], ['Sodík', 11, 98],
      ['Hořčík', 12, 650], ['Hliník', 13, 660], ['Křemík', 14, 1414], ['Síra', 16, 115], ['Vápník', 20, 842], ['Titan', 22, 1668],
      ['Chrom', 24, 1907], ['Železo', 26, 1538], ['Nikl', 28, 1455], ['Měď', 29, 1085], ['Zinek', 30, 420], ['Gallium', 31, 30],
      ['Stříbro', 47, 962], ['Cín', 50, 232], ['Jod', 53, 114], ['Xenon', 54, -112], ['Wolfram', 74, 3422], ['Osmium', 76, 3033],
      ['Platina', 78, 1768], ['Zlato', 79, 1064], ['Rtuť', 80, -39], ['Olovo', 82, 327], ['Uran', 92, 1132], ['Plutonium', 94, 640],
    ],
  },
  {
    id: 'mice', name: 'Míče a koule', ask: 'Kolik váží a jaký má průměr?',
    x: { label: 'hmotnost', min: 1, max: 20000, log: true, ticks: [10, 100, 1000, 10000], fmt: (v) => kg(v / 1000) },
    y: { label: 'průměr', min: 0, max: 30, ticks: [5, 10, 15, 20, 25], fmt: (v) => `${num(v, 1)} cm` },
    items: [
      ['Fotbalový míč', 430, 22], ['Basketbalový míč', 610, 24], ['Tenisový míček', 58, 6.7], ['Golfový míček', 46, 4.3],
      ['Míček na stolní tenis', 2.7, 4], ['Volejbalový míč', 270, 21], ['Bowlingová koule', 6500, 21.6], ['Squashový míček', 24, 4],
      ['Baseballový míček', 145, 7.4], ['Kulečníková koule', 165, 5.7], ['Florbalový míček', 23, 7.2], ['Míč na házenou (muži)', 450, 19],
      ['Koule pro atletický vrh (muži)', 7260, 12], ['Kriketový míček', 160, 7.2], ['Koule na pétanque', 700, 7.5],
      ['Softballový míč', 190, 9.7], ['Lakrosový míček', 145, 6.3], ['Míč na vodní pólo (muži)', 425, 22],
    ],
  },
  {
    id: 'vesmir', name: 'Sluneční soustava', ask: 'Jak daleko je od Slunce a jaký má průměr?',
    x: { label: 'vzdálenost od Slunce', min: 35, max: 20000, log: true, ticks: [100, 300, 1000, 3000, 10000], fmt: unitSig('mil. km') },
    y: { label: 'průměr', min: 200, max: 400000, log: true, ticks: [1000, 10000, 100000], fmt: unitSig('km') },
    items: [
      ['Merkur', 58, 4879], ['Venuše', 108, 12104], ['Země', 150, 12742], ['Mars', 228, 6779], ['Jupiter', 778, 139820],
      ['Saturn', 1434, 116460], ['Uran', 2871, 50724], ['Neptun', 4495, 49244], ['Pluto', 5906, 2377],
      ['Trpasličí planeta Ceres', 414, 940], ['Trpasličí planeta Eris', 10150, 2326], ['Planetka Vesta', 353, 525],
    ],
  },
  {
    id: 'hory', name: 'Hory', ask: 'Kdy na ni poprvé vylezli a jak je vysoká?',
    x: { label: 'rok prvovýstupu', min: 1750, max: 2000, ticks: [1775, 1800, 1825, 1850, 1875, 1900, 1925, 1950, 1975], fmt: year },
    y: { label: 'nadmořská výška', min: 2000, max: 9600, ticks: [3000, 4000, 5000, 6000, 7000, 8000, 9000], fmt: unit('m') },
    items: [
      ['Mount Everest', 1953, 8849], ['K2', 1954, 8611], ['Mont Blanc', 1786, 4806], ['Matterhorn', 1865, 4478],
      ['Kilimandžáro', 1889, 5895], ['Aconcagua', 1897, 6961], ['Denali', 1913, 6190], ['Elbrus', 1874, 5642],
      ['Annapurna', 1950, 8091], ['Cerro Torre', 1974, 3128], ['Eiger', 1858, 3967], ['Nanga Parbat', 1953, 8126],
      ['Grossglockner', 1800, 3798], ['Triglav', 1778, 2864], ['Mount Vinson (Antarktida)', 1966, 4892],
      ['Mount Cook (Nový Zéland)', 1894, 3724], ['Olymp (Řecko)', 1913, 2918], ['Mount Kenya', 1899, 5199],
      ['Jungfrau', 1811, 4158], ['Ararat', 1829, 5137], ['Chimborazo (Ekvádor)', 1880, 6263], ['Fitz Roy', 1952, 3405],
    ],
  },
];

export const themeById = Object.fromEntries(THEMES.map((t) => [t.id, t]));

// Převod hodnoty na souřadnici mapy 0–1000 a zpět.
export function toPos(axis, v) {
  const f = axis.log ? Math.log : (n) => n;
  return ((f(v) - f(axis.min)) / (f(axis.max) - f(axis.min))) * 1000;
}
export function toValue(axis, p) {
  const t = p / 1000;
  if (axis.log) return Math.exp(Math.log(axis.min) + t * (Math.log(axis.max) - Math.log(axis.min)));
  return axis.min + t * (axis.max - axis.min);
}
