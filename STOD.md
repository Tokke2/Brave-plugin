# Stöd Brave-plugin

**Brave-plugin** är en samling gratis, reklamfria webbläsartillägg med öppen
källkod under [Apache-2.0-licensen](LICENSE). Du behöver inte donera, skapa ett
konto eller teckna en prenumeration för att använda tilläggen. Donationer är ett
frivilligt sätt att stötta utveckling och underhåll och låser inte upp några
extra funktioner.

| Tillägg | Vad det gör | Version |
| --- | --- | --- |
| [Sida till PDF](README.md) | Sparar sidor från utvalda webbplatser som PDF med ett klick. | 1.4.0 |
| [Scenkoll](scenkoll/README.md) | Listar ut vilken **film eller TV-serie** ett Shorts-, TikTok- eller Reels-klipp kommer från, och lär sig av dina svar. | 1.1.0 |
| Framtida tillägg | Samma stödavsnitt läggs till automatiskt – se [Nya tillägg](#gäller-alla-tillägg-nuvarande-och-framtida). | – |

## Donera

| Tjänst | Länk |
| --- | --- |
| PayPal | [Donera via PayPal](https://paypal.me/Rickard3dPrint) |
| Ko-fi | [Bjud på en kaffe via Ko-fi](https://ko-fi.com/tokke2) |

Du hittar samma länkar i tilläggen:

1. Klicka på tilläggets ikon i verktygsfältet och välj **Inställningar** (kugghjulet).
2. Rulla längst ner till **Stöd projektet**.
3. Välj **Donera via PayPal** eller **Bjud på en kaffe via Ko-fi**.
4. Länken öppnas i din standardwebbläsare. Kontrollera mottagare och belopp hos
   betaltjänsten innan du bekräftar.

Det finns också en **♥ Stöd**-länk längst ner i varje tilläggs panel som öppnar
den här sidan. Om webbläsaren inte öppnas från tillägget kan du använda länkarna
i tabellen direkt.

### Betalning och integritet

Tilläggen öppnar **bara länken**; betalningen sker hos PayPal eller Ko-fi. Inget
tillägg hanterar kort- eller betalningsuppgifter, och inget tillägg skickar
statistik, sidinnehåll, PDF:er, videoklipp eller inlärda svar till någon server.
Eventuella krav på konto, tillgängliga betalningssätt och villkor beror på den
tjänst du väljer.

## Hjälp till utan att donera

- **Dela projektet** med någon som kan ha nytta av det eller ge
  [Brave-plugin en stjärna på GitHub](https://github.com/Tokke2/Brave-plugin).
- **Rapportera fel eller föreslå förbättringar.** Beskriv vad du försökte göra,
  vad som hände och vad du förväntade dig. Ange gärna webbläsare och version
  (Brave/Chrome), operativsystem (Windows, macOS eller Linux) och tilläggets
  version. Ta bort personuppgifter,
  API-nycklar (t.ex. TMDb-nyckeln), klipp-URL:er och innehåll från PDF:er innan
  du delar loggar eller skärmbilder.
- **Bidra med kunskap till Scenkoll.** Exportera kunskapsfilen under
  *Inställningar → Självlärande* och dela den. Då förbättras andras uppslag utan
  att någon server eller något konto behövs.
- **Bidra med kod, tester eller dokumentation.** Börja med
  [README](README.md) för installation och [utvecklingsavsnittet](README.md#utveckling)
  för `npm test` och `npm run check`.

## Behöver du hjälp med tilläggen?

- **Installera i Brave/Chrome:** se [Installation i README](README.md#installation)
  respektive [Scenkolls README](scenkoll/README.md#installation).
- **Sida till PDF:** [Felsökning](README.md#felsökning) och
  [Inställningar](README.md#inställningar).
- **Scenkoll:** [Begränsningar](scenkoll/README.md#begränsningar) och
  [Inställningar](scenkoll/README.md#inställningar).
- **Hittar du inte svaret?** Gå till
  [Brave-plugins projektsida](https://github.com/Tokke2/Brave-plugin) för att leta
  efter tidigare felrapporter eller lämna ett förslag.

## Gäller alla tillägg (nuvarande och framtida)

Stödavsnittet är **delat** i hela repot, så att alla tillägg som skapas här får
samma länkar, samma text och samma knappar:

- `STOD.md` – den här sidan, den enda källan för texten.
- `templates/STOD-AVSNITT.md` – kort avsnitt som stoppas in i varje tilläggs README.
- `templates/support.js` – länkarna och hjälpfunktionen som kopieras till
  varje tilläggs `src/lib/support.js`.
- `templates/STOD-KORT.html` – kortet i inställningssidorna.
- `scripts/sync-support.mjs` – synkar allt ovan.

Lägg till ett nytt tillägg genom att skapa en mapp med en egen `manifest.json`
och en `README.md`. Kör sedan:

```bash
npm run support:sync
```

Skriptet hittar automatiskt alla tillägg (roten + undermappar med
`manifest.json`), kopierar `support.js` och uppdaterar README-avsnittet mellan
markörerna `<!-- STOD:START -->` och `<!-- STOD:END -->`. Det är idempotent:
kör det igen efter att du ändrat `STOD.md` eller mallen. Lägg dessutom in
innehållet från `templates/STOD-KORT.html` i tilläggets `options.html` och
koppla knapparna med `openSupportLink()` enligt `templates/README.md`.

Donationslänkarna i `templates/support.js` är desamma som i tabellen ovan.
Ändra dem där och kör `npm run support:sync` så uppdateras alla tillägg.
