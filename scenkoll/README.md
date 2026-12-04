# Scenkoll

**Vilken film eller TV-serie är klippet från?** Ett fristående webbläsartillägg
för **Chrome** och **Brave** som hjälper dig hitta källan till YouTube Shorts-,
TikTok- och Instagram Reels-klipp – och som **blir bättre ju mer du använder det**.

När du ser en scen i flödet brukar svaret redan finnas i texten runt klippet: i
beskrivningen, i en hashtagg, i undertexterna eller i kommentarerna (”The Matrix
(1999)”, ”Severance”, ”ur serien The Bear”). Scenkoll samlar ledtrådarna,
rangordnar troliga titlar, kontrollerar dem mot en film- **och** serie-databas
och låter dig bekräfta svaret. Bekräftade svar sparas lokalt och vägs tyngre
nästa gång.

> Det här är **inte** bildigenkänning med AI. Tillägget läser texten på sidan och
> kan dessutom fånga en bildruta som du själv klistrar in i Google Lens. Ingen
> video laddas upp. Vid verifiering skickas sökord till TMDb eller Wikipedia.

Del av [Brave-plugin](../README.md). Release: [Scenkoll 1.1.0 – Film & serie](../RELEASES.md#scenkoll-110--film--serie).

---

## Funktioner

| Funktion | Beskrivning |
| --- | --- |
| **Film och TV-serie** | Söker i både TMDb:s `/search/movie` **och** `/search/tv`, samt Wikipedia med `film OR tv-serie OR serie`. Panelen visar om träffen är en film eller en TV-serie. |
| **Läs klippet** | Hämtar titel, beskrivning, kanal, hashtaggar, kommentarer och – på YouTube – hela undertextspåret. |
| **Rangordna gissningar** | Väger ord efter var de hittades. Titlar som nämns i flera kommentarer hamnar överst. |
| **Självlärande** | *Stämmer svaret?* → **Ja, rätt** eller **Nej, rätta**. Bekräftade titlar får högre vikt, underkända lägre. Lokal inlärning kräver ingen server, AI-tjänst eller konto. |
| **Dela kunskap** | Exportera den inlärda kunskapen som JSON och importera den hos någon annan. Ju fler som använder och delar, desto bättre blir uppslagen – helt lokalt. |
| **Bekräfta** | Med en egen (gratis) TMDb-nyckel visas affisch, årtal, handling och länk. Utan nyckel används Wikipedias sök-API. |
| **Sök vidare** | Enklickslänkar till Google, IMDb, TMDb (film + serier), Wikipedia, Reddit och YouTube – plus en sökning på en replik ur undertexten. |
| **Sök med bildruta** | Fångar bilden som visas just nu som PNG, kopierar den till urklipp och öppnar Google Lens. |
| **Egen text** | Klipp in en replik, ett namn eller en länk direkt i panelen – fungerar även på andra sidor. |
| **Högerklicksmeny** | Markera en replik på valfri sida → ”Scenkoll: sök på markerad text”. |
| **Svenska / engelska** | Följer webbläsarens språk eller väljs i inställningarna. Även ljust/mörkt tema. |
| **Historik & stöd** | De tio senaste träffarna sparas lokalt. Delat [Stöd-avsnitt](../STOD.md) med donationslänkar. |

---

## Installation

1. Ladda ner eller kopiera mappen `scenkoll` (den som innehåller `manifest.json`).
2. Öppna `brave://extensions` (eller `chrome://extensions`) och slå på **Utvecklarläge**.
3. Klicka **Läs in opackat** och välj mappen `scenkoll`.
4. Fäst gärna ikonen i verktygsfältet.

Tillägget ber bara om åtkomst till den flik du **själv** öppnar panelen på
(`activeTab`), plus TMDb/Wikipedia för uppslagen. Inga breda behörigheter till
YouTube, TikTok eller Instagram behövs.

---

## Användning

1. Spela upp klippet (gärna med kommentarerna öppna om sajten kräver det).
2. Klicka på tilläggsikonen. Panelen läser sidan automatiskt – eller klicka **Hitta filmen**.
3. Överst visas den troligaste **filmen eller TV-serien** med en grad av säkerhet och en typ-etikett.
4. **Lär tillägget:** klicka **Ja, rätt** eller **Nej, rätta** och skriv rätt titel. Svaret sparas direkt och nästa uppslag väger om gissningarna.
5. Klicka på TMDb/Wikipedia/Google för att bekräfta, eller på en av de andra gissningarna.
6. Hittades ingenting? Prova **Sök med en bildruta** eller klistra in en replik i rutan längst ner.

**Sök med bildruta:** klicka *Kopiera bildruta*, klicka *Öppna Google Lens* och
klistra in bilden med `Ctrl+V`. (Webbläsare tillåter inte att ett tillägg laddar
upp en bild direkt till Lens, därför görs sista steget manuellt.)

---

## Så fungerar det

1. Panelen skickar `COLLECT_CLUES` till ett innehållsskript som injiceras på
   begäran i den aktiva fliken. Skriptet läser bara det som redan finns i DOM:en
   (och YouTubes publika undertextspår, om sidan exponerar det).
2. `src/lib/clues.js` letar efter titlar i mönster som *”from The Matrix (1999)”*,
   *”serie: Severance”*, *”ur serien The Bear”*, citattecken, hashtaggar
   (`#TheDarkKnight` delas upp), korta kommentarer och versala ordföljder. Brus
   som `#fyp`, *”follow for more”* och rena repliker filtreras bort.
3. `src/lib/learning.js` väger in tidigare svar: bekräftade titlar får bonus,
   underkända får avdrag, och återkommande ledtrådsord stärker träffen.
4. `src/background.js` verifierar toppkandidaterna i **båda** TMDb-databaserna
   (film + TV) eller mot Wikipedia, och sätter `kind: movie | tv`.
5. Panelen bygger sök-URL:er, visar en förhandsvisning av bildrutan och tar emot
   din återkoppling.

### Vad som sparas vid inlärning

Endast titeln, typen (film/serie), en räknare och **några enstaka ord** ur
klippets text – aldrig hela sidor, URL:er, videor, PDF:er eller personuppgifter.
Kunskapen ligger i `chrome.storage.local`, kan raderas när som helst och kan
exporteras som en `scenkoll-kunskap.json`. Lokal kunskap skickas inte automatiskt till någon server. Ord kan innehålla känslig information, så granska filen innan du delar den.

---

## Inställningar

| Inställning | Standard | Vad den gör |
| --- | --- | --- |
| **API-nyckel (TMDb)** | tom | Valfri egen nyckel från themoviedb.org → Settings → API. Sparas lokalt. |
| **Språk för uppslag** | Svenska | Wikipedia-språk för nyckelfria verifieringar. |
| **Antal kommentarer** | 40 | 5–100 kommentarer läses per klipp. |
| **Sök automatiskt** | på | Gör ett uppslag direkt när panelen öppnas. |
| **Bekräfta gissningar** | på | Stäng av för ett helt offline-uppslag. |
| **Sök även i TV-serier** | på | Slår upp både filmer och serier. Av = bara filmer. |
| **Använd inlärning** | på | Av = inga svar sparas och inga inlärda vikter används. |
| **Exportera / importera kunskap** | – | Dela inlärningen som JSON; import slår ihop med befintlig kunskap. |
| **Språk / tema** | auto / auto | Gränssnittet följer webbläsaren och systemet. |
| **Historik** | – | Rensa de senaste träffarna eller återställ allt. |

---

## Behörigheter – och varför

| Behörighet | Används till |
| --- | --- |
| `activeTab` | Läsa den flik du själv öppnar panelen på. |
| `scripting` | Injicera innehållsskriptet vid klick – inte på alla sidor hela tiden. |
| `storage` | Inställningar, historik och inlärd kunskap – allt lokalt. |
| `clipboardWrite` | Kopiera bildrutan så att den kan klistras in i Google Lens. |
| `contextMenus` | Högerklicksvalet för markerad text. |
| `https://api.themoviedb.org/*` | Slå upp film- och seriedata med din egen nyckel. |
| `https://image.tmdb.org/*` | Visa affischen i panelen. |
| `https://*.wikipedia.org/*` | Nyckelfri verifiering när TMDb-nyckel saknas. |

---

## Begränsningar

- Ingen AI-analys av bild eller ljud: klipp utan textledtrådar ger inga gissningar.
  Använd i stället bildrutan + Google Lens, eller klistra in en replik.
- Lokal inlärning lagras per webbläsare. Gemensam kunskap via GitHub är frivillig och bygger på manuellt inskickade och granskade ärenden; den delas inte automatiskt från dina lokala svar.
- Undertexter finns bara om klippet har textning och YouTube exponerar spåret.
  Synliga undertexter samlas dessutom upp medan klippet spelas.
- Kommentarer kan vara lazy-laddade. Öppna kommentarsfältet och kör **Sök igen**.
- Vissa videoströmmar gör `<canvas>` ”tainted”; då kan ingen bildruta hämtas.
- TMDb kräver en egen gratis API-nyckel. Utan den används Wikipedia och länkar.
- Google Lens tar inte emot bilder direkt från tillägg – därför urklipp + `Ctrl+V`.
- Endast `http`/`https`; webbläsarens interna sidor (`brave://`, `chrome://`) kan inte läsas.
- Tillägget installeras opackat och uppdateras inte automatiskt.

---

## Utveckling

Från **repots rot** (`Brave-plugin/`):

```bash
npm test                 # node:test för båda tilläggen
npm run test:scenkoll    # bara Scenkolls tester
npm run check            # syntaxkontroll av alla skript
npm run support:sync     # synka delat Stöd-avsnitt till alla tillägg
```

```
scenkoll/
├── manifest.json
├── icons/                 # ikon.svg, icon16.svg + PNG 16/32/48/128
├── fonts/                 # Inter (variabel, latin) + OFL-licens
├── src/
│   ├── background.js      # service worker: inlärning, film+serie, länkar, meny
│   ├── content.js         # klassiskt skript: text, undertexter och bildruta
│   ├── theme-init.js      # rätt tema före första målningen
│   ├── popup.html/.css/.js
│   ├── options.html/.css/.js
│   ├── ui.css             # delad design (egen accent)
│   └── lib/
│       ├── sources.js     # känner igen Shorts/TikTok/Reels-URL:er (ren)
│       ├── clues.js       # letar och viktar titlar (ren)
│       ├── movies.js      # film + TV-serie, länkar, TMDb/Wikipedia (ren)
│       ├── learning.js    # självlärande, export/import (ren)
│       ├── settings.js    # storage + standardvärden (ren)
│       ├── i18n.js        # svenska/engelska (ren)
│       ├── support.js     # delade stöd-länkar (synkas)
│       └── theme.js       # auto/ljust/mörkt
└── tests/                 # node:test, inga beroenden
```

Aktuell version: **1.1.0** – se [RELEASES.md](../RELEASES.md). Ändringar slår
igenom efter **Ladda om** på `brave://extensions`.

<!-- STOD:START -->
## ♥ Stöd projektet

Tilläggen i **Brave-plugin** är gratis, reklamfria och öppen källkod under
[Apache-2.0-licensen](https://github.com/Tokke2/Brave-plugin/blob/main/LICENSE).
Du behöver inte donera, skapa ett konto eller teckna en prenumeration.
Donationer är frivilliga och låser inte upp några extra funktioner.

| Tjänst | Länk |
| --- | --- |
| PayPal | [Donera via PayPal](https://paypal.me/Rickard3dPrint) |
| Ko-fi | [Bjud på en kaffe via Ko-fi](https://ko-fi.com/tokke2) |

Du hittar samma länkar i tillägget: **Inställningar → Stöd projektet**, eller via
**♥ Stöd** längst ner i panelen. Tillägget öppnar bara länken – betalningen sker
hos PayPal eller Ko-fi. Kontrollera mottagare och belopp innan du bekräftar.

Vill du hellre hjälpa till utan att donera? Dela projektet, ge
[Brave-plugin en stjärna på GitHub](https://github.com/Tokke2/Brave-plugin),
rapportera fel eller bidra med kod, tester och dokumentation.
[Se hela stödsidan →](https://github.com/Tokke2/Brave-plugin/blob/main/STOD.md)
<!-- STOD:END -->

## Gemensam kunskap via GitHub

1. Öppna **Inställningar → Självlärande → Föreslå en titel på GitHub**.
2. Logga in på GitHub, fyll i filmens eller seriens titel, typ och en offentlig källa och skicka ärendet. Ärendet är offentligt: inkludera inga personuppgifter, privata länkar eller nycklar. Inget skickas automatiskt från lokal historik eller återkoppling.
3. En projektansvarig granskar förslaget och sätter etiketten `scenkoll-approved`. GitHub Actions lägger då in den godkända titeln i `scenkoll/data/community.json`. Endast titel och typ publiceras i filen, inte källa eller kontonamn.
4. Aktivera **Gemensam kunskap från GitHub** i inställningarna och spara. Vid uppslag hämtas listan högst en gång per dygn och lagras separat från din lokala kunskap. Vid nätverksfel används senaste giltiga cache. Ingen klipptext skickas till GitHub, men GitHub ser din IP-adress vid hämtning. Stäng av inställningen för att stoppa hämtning och användning.

Listan hjälper till att rangordna titlar som redan hittats i klippets text; den identifierar inte klipp utan textledtrådar. Inlärning måste vara aktiverad. Bidragen är inte automatiska: GitHub-konto, inskick och manuell granskning krävs.

### För projektansvariga

När ändringarna har integrerats i standardgrenen: aktivera GitHub Actions och Issues, skapa etiketten `scenkoll-approved` och tillåt arbetsflödets `GITHUB_TOKEN` att skriva repository-innehåll. Granska titel, typ och källa **innan** etiketten sätts. Roboten körs enbart när en person med skrivbehörighet sätter etiketten och gör en commit till standardgrenen; branchskydd som förbjuder detta måste konfigureras för roboten. Körningen syns under Actions. Vid misslyckad eller utebliven körning, kontrollera loggen och ta bort och sätt etiketten igen. Samtidiga godkännanden kan behöva köras om eftersom GitHub kan ersätta köade körningar. Ändringar av ett godkänt ärende uppdaterar inte automatiskt filen; rätta filen manuellt vid behov. Funktionen fungerar först efter publicering till `main`, inte bara i denna arbetskopia.

### Skärm och bildkvalitet

Panel och inställningar anpassas för smala fönster och hög webbläsarzoom. En
bildruta skapas först vid kopiering och behåller videons proportioner, med max
1280 pixlar på längsta sidan och ungefär 0,92 megapixlar. Mindre videor skalas
inte upp. Det ger mer detalj än tidigare gräns på 480 pixlar, men kan inte
återskapa skärpa som saknas i originalvideon. Undertextbevakning stängs efter
30 sekunder i stället för att söka igenom dokumentet kontinuerligt.
