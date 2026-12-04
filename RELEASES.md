# Releaser och namn

Repot innehåller flera fristående tillägg. Därför får **varje release ett namn
som säger vilket tillägg det gäller** – inte bara ett löpnummer. Konventionen:

| Del | Format | Exempel |
| --- | --- | --- |
| Release-namn | `<Tillägg> <version> – <kort tema>` | `Scenkoll 1.1.0 – Film & serie` |
| Git-tagg | `<mapp>-v<version>` | `scenkoll-v1.1.0` |
| Zip/asset | `<mapp>-v<version>.zip` | `scenkoll-v1.1.0.zip` |
| Repo-täckande tag | `v<version>` (äldre releaser) | `v0.0.2` |

Befintliga repo-täckande releaser: `v0.0.1` och `v0.0.2` (båda gäller
Sida till PDF). Nya releaser namnges per tillägg enligt tabellen ovan.

---

## Scenkoll 1.1.0 – Film & serie

**Tillägg:** [`scenkoll/`](scenkoll/README.md) · **Tagg:** `scenkoll-v1.1.0`
**Namn i Brave/Chrome:** *Scenkoll – vilken film eller serie är klippet från?*
**Status:** se GitHub-releasen för publiceringsstatus.

Scenkoll är ett nytt, fristående tillägg som hjälper dig lista ut vilken **film
eller TV-serie** ett YouTube Shorts-, TikTok- eller Instagram Reels-klipp kommer
ifrån.

Nyheter i 1.1.0 jämfört med första versionen:

- **Både film och TV-serie.** TMDb slås upp i både `/search/movie` och
  `/search/tv`, Wikipedia söks med `film OR tv-serie OR serie`, och panelen
  visar om träffen är en *Film* eller *TV-serie*. Går att stänga av i inställningarna.
- **Självlärande.** *Stämmer svaret?* i panelen låter dig bekräfta eller rätta
  en gissning. Bekräftade titlar vägs upp, underkända ned, och några ord ur
  klippets text sparas som ledtrådar. Ju mer tillägget används, desto bättre
  blir det. Allt sker lokalt – ingen AI-tjänst, server, konto eller telemetri.
- **Delbar kunskap.** Kunskapsbasen kan exporteras som JSON och importeras av
  någon annan, så att en hel grupp får nytta av samma inlärning.
- **Stöd för projektet.** Delat Stöd-avsnitt, donationslänkar och en mall som
  synkas till alla tillägg i repot (`npm run support:sync`). Se [STOD.md](STOD.md).

Ingår även från 1.0.0: ledtrådar från titel, beskrivning, hashtaggar,
kommentarer och undertexter; rangordnade gissningar; Wikipedia utan API-nyckel;
söklänkar till Google, IMDb, TMDb, Reddit och YouTube; bildruta till Google
Lens; svenska/engelska; ljust/mörkt tema; historik.

**Testat:** `npm test` (103 tester) och `npm run check` utan fel. Riktig
testning i Brave/Chrome på Windows, macOS och Linux återstår.

---

## Sida till PDF 1.4.0 – Ren utskrift

**Tillägg:** rotmappen · **Senaste repo-release:** `v0.0.2`
**Namn i Brave/Chrome:** *Sida till PDF*

Sparar sidor från utvalda webbplatser som PDF med ett klick. Artikelläge, mörk
utskrift, autoskala, källrad i sidfoten, tema, språk, import/export och
snabbkommandon. Se [README](README.md) och [FORBATTRINGAR.md](FORBATTRINGAR.md).

---

## Inför en publicering

1. Uppdatera `version` i tilläggets `manifest.json` och versionsraden i dess README.
2. Lägg till en sektion ovan med namn, tagg och nyheter.
3. Kör `npm test`, `npm run check` och `npm run support:sync`.
4. Zippa tilläggets mapp (utan `.git`, `node_modules` och tester) som
   `<mapp>-v<version>.zip`.
5. Publicera först när ändringarna är commitade och pushade:
   `gh release create <mapp>-v<version> <zip> --title "<Release-namn>" --notes-file -`.

Donationer är frivilliga och låser inte upp något – se [STOD.md](STOD.md).

### Gemensam kunskap (under utveckling)

Valfri hämtning av granskade titlar från GitHub och ett arbetsflöde som behandlar godkända ärenden. Kräver publicering till standardgrenen och konfigurering enligt [Scenkolls README](scenkoll/README.md#för-projektansvariga); ännu inte driftsatt.

## Stabilitet och säkerhet

Artikelläget bygger om innehåll från en begränsad lista av säkra HTML-element;
aktiva element, händelsehanterare och osäkra URL-scheman tas bort. Scenkolls
kö för inlärning kan återhämta sig efter ett tillfälligt skrivfel och rapporterar
felet; den gemensamma listan kan användas även om lokal cachelagring misslyckas.
Detta är begränsade återhämtningsåtgärder, inte en garanti att alla fel lagas.

Paketet innehåller två separata zip-filer, en per tillägg. Installera den
uppackade mappen via utvecklarläget. GitHubs Source code innehåller hela
projektet, inklusive tester, dokumentation och robotens arbetsflöde.
