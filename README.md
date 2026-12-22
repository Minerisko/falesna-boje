# Falešná bóje

Vědomostní lov s blafováním do prohlížeče pro 2 až 8 kámošů. Každá otázka má dvě souřadnice a každá bóje může být falešná.

## Pravidla

- Dostaneš třeba Eiffelovu věž a mapu, kde je vodorovně rok dokončení a svisle výška. Hoď síť tam, kde se obojí potká.
- **Velikost sítě:** malá dává 100 bodů, střední 60, velká 30.
- **Zakotvit:** tvoje bóje se hned ukáže ostatním. První úlovek má bonus 20 bodů. Za každého, kdo pak chytí ve tvé stopě, dostaneš dalších 20.
- **Falešná bóje:** pro ostatní vypadá jako pravá. Skutečnou síť potom hodíš potají. Za každého, kdo na falešnou skočí a mine, dostaneš 40 bodů. Na hru máš 2 až 4 falešné bóje podle počtu lovů, v jednom lovu jde použít jen jedna.
- Poslední lov je za dvojnásobek.

## Jak hrát s kámoši

Jeden hráč založí lobby a pošle čtyřpísmenný kód nebo odkaz. Vybere počet lovů, čas a témata a vypluje. Komu vypadne spojení, může se vrátit ke svým bodům. Bez kámošů jde hrát proti botům.

Hra spojuje prohlížeče přímo mezi sebou (WebRTC) a běží u toho, kdo lobby založil, proto musí nechat okno otevřené. Hráči se najdou přes veřejný server [PeerJS](https://peerjs.com). Některé školní a firemní sítě přímé spojení blokují.

## Spuštění

Celá hra je v jediném souboru `index.html`. Aby se kámoši mohli připojit odkazem, zapni GitHub Pages: Settings → Pages → Deploy from a branch → `main`, složka `/ (root)`. U bezplatného účtu musí být repozitář veřejný.

## Úpravy

```
cd src
npm ci
npm test
npm run build
```

`index.html` vzniká příkazem `npm run build`, needituj ho ručně. Otázky jsou v `src/facts.js`, body a pravidla na začátku `src/logic.js`.

Část hodnot je zaokrouhlená nebo typická (hmotnost a březost zvířat, jídlo, míče). U staveb se počítá celková výška.

## Použité zdroje

Knihovna PeerJS (MIT). Písmo Barlow Condensed (SIL OFL 1.1).
