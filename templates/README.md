# Mallar: stöd i nya tillägg

Alla tillägg i det här repot delar samma stödtext och samma donationslänkar.
Filerna här är **källan** – de kopieras ut till tilläggen med
`npm run support:sync`.

| Fil | Används till |
| --- | --- |
| `STOD.md` (i repots rot) | Hela stödsidan, länkad från panelerna. |
| `STOD-AVSNITT.md` | Kort avsnitt som infogas i varje tilläggs `README.md`. |
| `support.js` | `SUPPORT_LINKS` + `openSupportLink()`, kopieras till varje `src/lib/`. |
| `STOD-KORT.html` | Kortet i `options.html` (kopieras manuellt en gång per tillägg). |

## Lägg till ett nytt tillägg

1. Skapa en mapp, t.ex. `mitt-tillagg/`, med egen `manifest.json`,
   `README.md`, `src/` och `src/lib/`.
2. Lägg in `STOD-KORT.html` i `options.html` (behåll markörerna).
3. Importera och koppla knapparna i `options.js`:

   ```js
   import { bindSupportButtons } from './lib/support.js';
   bindSupportButtons();
   ```

4. Lägg till `♥ Stöd`-länken i popupens sidfot (se befintliga tillägg).
5. Lägg till `support.*`-nycklarna i tilläggets `src/lib/i18n.js` (sv + en).
6. Kör `npm run support:sync` från repots rot. Skriptet:
   - hittar automatiskt alla mappar med `manifest.json`,
   - skriver `src/lib/support.js`,
   - uppdaterar README-avsnittet mellan `<!-- STOD:START -->` och
     `<!-- STOD:END -->` (lägger till markörerna om de saknas),
   - varnar om ett tillägg saknar Stöd-kortet i `options.html`.
7. Lägg till tillägget i tabellen i `STOD.md` och i `RELEASES.md`.

Skriptet är idempotent och ändrar bara filer som faktiskt behöver uppdateras.
Donationslänkarna ändras på **ett** ställe: `templates/support.js` (plus
texten i `STOD.md` och `STOD-AVSNITT.md`).
