> *Deze tekst is autonoom gegenereerd door een AI-agent (Claude Code).*

# Zoekmodus voor de Traktor Kontrol S2 MK1 in Mixxx

Zoek tracks op artiest of titel met alleen de BROWSE-knop van je S2 MK1,
zonder toetsenbord of muis.

| Bediening | Werking |
|---|---|
| **Shift + BROWSE indrukken** | zoekmodus aan; het zoekveld krijgt focus en toont een oranje blokje met het gekozen teken |
| **BROWSE draaien** (zoekmodus) | kies een teken: A–Z, 0–9, spatie (getoond als `␣`); loopt rond in beide richtingen. Alleen het oranje blokje verandert, het filter nog niet |
| **BROWSE kort indrukken** | zet het gekozen teken achter de zoekterm; Mixxx filtert direct |
| **BROWSE lang indrukken** (≥ 0,5 s) | wist het laatste teken (voegt dan niets toe). Blijf je vasthouden, dan wist hij na 1 s elke 0,25 s nog een teken |
| **Shift + BROWSE opnieuw** | zoekmodus uit; de zoekterm blijft staan en de tracklijst krijgt focus |
| daarna **BROWSE draaien / LOAD A / LOAD B** | zoals altijd: door de resultaten bladeren en laden |

Tijdens de zoekmodus brandt het waarschuwingslampje van de S2 (rood `!`).
Decks, mixer, effecten, hotcues en LOAD werken tijdens het zoeken gewoon door.
Buiten de zoekmodus werkt alles exact als de standaard S2 MK1-mapping van
Mixxx 2.5.6, met één uitzondering: **Shift + BROWSE indrukken** schakelt nu de
zoekmodus in plaats van "focus terug" (`MoveFocusBackward`).

---

## Waarom een aangepaste Mixxx nodig is

Mixxx 2.5 heeft geen manier om vanuit een controllerscript tekst in het
zoekveld te zetten. Controllerscripts kunnen alleen getallen naar
Mixxx-controls schrijven; voor het zoekveld bestaan alleen
`focused_widget` (focus), `search_history_*` (eerdere zoekopdrachten) en
`clear_search` (wissen). Dat is ook zo in de nieuwste ontwikkelversie (2.7-alpha).

Alternatieven die ik heb afgewogen:

* **Toetsaanslagen nabootsen met een hulpprogramma** (`xdotool`, `ydotool`,
  `wtype`): toetsaanslagen gaan altijd naar het venster dat op dat moment de
  focus heeft. Verliest Mixxx de focus (melding, ander venster), dan komt de
  invoer in een ander programma terecht. Op Wayland werkt `xdotool` niet en
  vraagt `ydotool` root-rechten via `/dev/uinput`. Dat voldoet niet aan de eis
  dat invoer nooit in een ander venster belandt.
* **Toegankelijkheidsinterface (AT-SPI)**: kan in theorie tekst in één
  specifiek widget zetten, maar is kwetsbaar, vraagt extra
  Qt-instellingen en kan het voorlopige teken niet tonen zonder alsnog
  Mixxx aan te passen.

Daarom is Mixxx zelf minimaal uitgebreid met drie controls:

| Control | Betekenis |
|---|---|
| `[Library],search_char_preview` | Unicode-code van het teken dat als voorbeeld achter de zoektekst wordt getoond (0 = verbergen). Wijzigt het filter niet. |
| `[Library],search_append_char` | Zet het teken met deze Unicode-code achter de zoektekst en zoekt direct. |
| `[Library],search_delete_char` | Wist het laatste teken en zoekt direct. |

Deze controls werken rechtstreeks op het zoekveld in Mixxx. Er worden geen
toetsaanslagen gemaakt, dus:

* het werkt **hetzelfde onder Wayland en X11** (er is geen enkele
  afhankelijkheid van de displayserver);
* invoer kan **nooit in een ander venster** terechtkomen, ook niet als Mixxx de
  focus verliest. Zonder focus gaat het typen gewoon door in het zoekveld van
  Mixxx.

Welke je gebruikt zie je in **Systeeminstellingen → Info over dit systeem →
Grafisch platform** (Kubuntu 24.04 gebruikt standaard X11, 24.10 en nieuwer
Wayland). Voor de zoekmodus maakt het niet uit.

Alleen het *verplaatsen van de focus* (`focused_widget`) en het bladeren met
BROWSE na het zoeken (`MoveVertical`) doen in Mixxx bewust niets als geen enkel
Mixxx-venster de focus heeft. Dat is standaardgedrag van Mixxx, geen gevolg
van deze wijziging, en ook dan gaat er niets naar een ander venster.

De wijziging is gebaseerd op **Mixxx 2.5.6** (laatste stabiele versie), branch
`s2mk1-text-search-2.5`. De S2 MK1-mapping en de HID-parser zijn in 2.5.6 en in
de huidige ontwikkelversie identiek.

## USB-ID 17cc:1100 of 17cc:1101

De ingebouwde Mixxx-mapping noemt alleen `17cc:1101`; jouw KDE Infocentrum toont
`17cc:1100`. Beide ID's komen voor bij de S2 (MK1). Mixxx gebruikt het ID alleen
om een mapping automatisch voor te stellen; met de hand kiezen werkt altijd. De
nieuwe mapping vermeldt **beide** ID's. Het HID-rapportformaat is hetzelfde
(dat blijkt uit het feit dat je controller met de standaardmapping al werkt).
In de e2e-test is de nep-controller bewust als `17cc:1100` aangemeld.

## Faderkalibratie

De standaard S2 MK1-mapping van Mixxx 2.5.6 leest de fader- en
knopkalibratie al uit de controller zelf (feature reports `0xD0`–`0xD4`). De
zoekmodus-mapping neemt dat ongewijzigd over. Heb je zelf een aangepaste
kalibratie-mapping gemaakt, dan staat die in je eigen map `controllers`; die
kon ik vanaf hier niet zien. Zie "Eigen mapping" onderaan.

---

## Installeren (via Dolphin en Discover)

Het pakket `mixxx-zoekmodus_2.5.6+zoekmodus1_amd64.deb` is gebouwd voor
**Kubuntu/Ubuntu 24.04 LTS** (64-bit). Het installeert naast je huidige Mixxx
in `/opt/mixxx-zoekmodus` en verandert niets aan je bestaande Mixxx.

1. Sla het `.deb`-bestand op in je map **Downloads**.
2. Open **Dolphin** → **Downloads**, dubbelklik op het `.deb`-bestand.
3. **Discover** opent. Klik **Installeren** en voer je wachtwoord in.
4. Zet de S2 MK1 aan en steek hem in (opnieuw), zodat de USB-rechten gelden.
5. Start via het startmenu: **Mixxx (zoekmodus S2 MK1)**.

Bij de eerste start wordt je map `~/.mixxx` gekopieerd naar
`~/.mixxx-zoekmodus` (instellingen, bibliotheek, kratten, playlists, eigen
mappings). De waveform-cache wordt gedeeld in plaats van gekopieerd. Je gewone
Mixxx en zijn bibliotheek blijven dus volledig onaangeroerd. Wijzigingen die je
in de zoekmodus-versie maakt (nieuwe kratten, playlists) komen niet in je gewone
Mixxx terecht.

De zoekmodus-mapping wordt bij elke start automatisch neergezet in
`~/.mixxx-zoekmodus/controllers/` als **gebruikersmapping**.

> Draait je huidige Mixxx als Flatpak of heb je een andere Kubuntu-versie dan
> 24.04? Zie "Andere Kubuntu-versie" onderaan.

## Mapping kiezen (en terugschakelen)

1. Mixxx (zoekmodus) → **Opties → Voorkeuren → Controllers**.
2. Klik links op je **Traktor Kontrol S2**.
3. Kies bij **Load Mapping**:
   **Native Instruments Traktor Kontrol S2 Mk1 (zoekmodus)**.
4. Zorg dat **Enabled/Ingeschakeld** aangevinkt is → **OK**.

Terugschakelen gaat op dezelfde plek: kies weer
**Native Instruments Traktor Kontrol S2 Mk1** (de standaardmapping), of je eigen
mapping. Terug naar je gewone Mixxx: start gewoon "Mixxx" in plaats van
"Mixxx (zoekmodus S2 MK1)". Verwijderen kan in **Discover → Geïnstalleerd →
mixxx-zoekmodus → Verwijderen**.

## Testen op je S2 (ongeveer 5 minuten)

Laad eerst een track op deck A en zet hem aan, zodat je hoort dat afspelen
doorloopt. Kies links in de bibliotheek **Tracks**.

| # | Doe dit | Verwacht |
|---|---|---|
| 1 | Druk **Shift + BROWSE** | Rode `!`-lamp aan; oranje blokje **A** in het zoekveld (de zoekmodus begint altijd bij A) |
| 2 | Draai BROWSE één tik naar links | Blokje toont **␣** (spatie); nog een tik: **9**. Draai terug naar **A**. Het tracklijst-filter verandert niet |
| 3 | Draai naar **N**, druk kort | Zoekveld: `N`, lijst filtert direct |
| 4 | Eén tik rechts (**O**), druk kort; dan 6 tikken links (**I**), druk kort | Zoekveld: `NOI` |
| 5 | Houd BROWSE ± 1 seconde vast en laat los | Zoekveld: `NO` (geen extra teken erbij) |
| 6 | Draai snel heen en weer | Alleen het blokje springt; er komen geen tekens bij |
| 7 | Druk tijdens het zoeken **Play** op deck A, een **hotcue-pad**, beweeg een **fader** | Werkt zoals altijd; zoekmodus blijft aan |
| 8 | Druk **Shift + BROWSE** | Lamp uit, blokje weg, `NO` blijft staan, tracklijst heeft focus |
| 9 | Draai BROWSE | Selectie loopt door de gefilterde resultaten |
| 10 | Druk **LOAD A** | Geselecteerde track laadt op deck A |
| 11 | Draai/druk BROWSE nogmaals, druk **Shift + BROWSE** twee keer | Normale werking; zoekmodus weer aan en uit |

Herstel het oorspronkelijke filter met **Shift + BROWSE** → BROWSE vasthouden
tot het zoekveld leeg is → **Shift + BROWSE**.

## Instellingen in de mapping

Bovenaan `Traktor-Kontrol-S2-MK1-zoekmodus.js` (te openen met Kate):

| Constante | Standaard | Betekenis |
|---|---|---|
| `SearchCharacters` | `A–Z 0–9 spatie` | tekens in draaivolgorde |
| `SearchLongPressMilliseconds` | 500 | vanaf hoe lang indrukken een teken gewist wordt |
| `SearchDeleteRepeatDelayMilliseconds` | 1000 | doorwissen bij vasthouden; `0` = per lange druk precies één teken |
| `SearchDeleteRepeatMilliseconds` | 250 | tempo van het doorwissen |
| `SearchDebounceMilliseconds` | 40 | negeert contactdender van de knop |
| `SearchModeUsesWarningLed` | `true` | rode lamp tijdens zoekmodus |

Let op: het startscript zet bij elke start de meegeleverde versie terug. Wil je
eigen wijzigingen bewaren, sla het bestand dan op onder een andere naam en pas
de bestandsnaam in het `.hid.xml`-bestand (ook onder een nieuwe naam) aan.

## Eigen mapping (bijv. aangepaste kalibratie)

Als je zelf een aangepaste S2 MK1-mapping had, staat die nu ook in
`~/.mixxx-zoekmodus/controllers/` en kun je hem kiezen. De zoekmodus zit in
één losse klasse `SearchMode` plus de twee functies `browseEncoderCallback` en
`browseEncoderPress` (en een regel in `constructor` en `shutdown`). Die
onderdelen kunnen in een eigen S2 MK1-script worden overgenomen.

---

## Andere Kubuntu-versie of Flatpak

Het `.deb`-pakket is gebouwd en getest op **Ubuntu 24.04 LTS**
(Qt 6.4). Op een nieuwere Kubuntu kan Discover melden dat bibliotheken
ontbreken; dan bouw ik het pakket graag opnieuw voor jouw versie (laat me de
versie uit **Systeeminstellingen → Info over dit systeem** weten). Draait je
huidige Mixxx als Flatpak (Discover toont dan "Flathub" als bron), dan staan je
instellingen in `~/.var/app/org.mixxx.Mixxx/.mixxx` in plaats van `~/.mixxx`;
het startscript neemt dan niets over en je begint met een lege bibliotheek.
Ook dat kan ik aanpassen.

In deze build zijn twee onderdelen uitgeschakeld omdat hun broncode niet te
downloaden was: **toonsoortdetectie met KeyFinder** (Mixxx gebruikt dan
Queen Mary) en **Engine Prime-export**. Voor de zoekmodus doet dat er niet toe.

## Hoe dit getest is

* **Mixxx-onderdelen (C++)**: 10 unittests voor het zoekveld
  (`src/test/wsearchlineedit_test.cpp`), allemaal geslaagd.
* **Mapping (JavaScript)**: 13 tests met een nagebootste S2 en klok
  (`tests/mapping.test.js`), allemaal geslaagd: invoeren, rondlopen, `NOI`,
  lang drukken, contactdender, snel draaien, Play/hotcues/faders/LOAD
  tijdens het zoeken, Shift van deck B.
* **Echte Mixxx 2.5.6 + wijziging** met een nep-S2 (`17cc:1100`) die
  HID-rapporten aanlevert (`tests/e2e/`):
  * **X11**: hele scenario met screenshots hieronder: `A` → `N` → `NO` → `NOI`
    (4 resultaten), lang drukken → `NO`, snel draaien verandert niets,
    verlaten (tekst blijft, tracklijst focus), bladeren naar *Noisia –
    Machine Gun*, **LOAD A** laadt hem op deck A. Play en hotcue 1 werkten
    tijdens de zoekmodus. Typen werkte ook zonder vensterfocus.
  * **Wayland** (Weston, Qt-platform `wayland`, geen X-server): `N` → `NO` →
    `NOI` → `NO` kwam in het zoekveld en filterde, terwijl geen enkel
    Mixxx-venster focus had. Bladeren en focus wisselen doen dan bewust niets
    (standaardgedrag, zie boven).
  * Het `.deb`-pakket is geïnstalleerd en gestart; `~/.mixxx` bleef
    byte-voor-byte gelijk.

![Invoeren](docs/e2e-invoeren.png)
![Wissen, verlaten en bladeren](docs/e2e-wissen-verlaten-bladeren.png)
![Laden op deck A](docs/e2e-laden-deck-a.png)

## Wat alleen op je echte S2 te controleren is

1. **USB-ID en rechten**: of je S2 als `17cc:1100` zonder extra stappen
   verschijnt in Voorkeuren → Controllers (na opnieuw insteken).
2. **Draaigevoel**: of één klik van BROWSE precies één teken verder is.
3. **Knopdender**: of één korte druk altijd precies één teken toevoegt
   (anders `SearchDebounceMilliseconds` verhogen).
4. **Welk lampje** het waarschuwingslampje is (rode `!`).
5. **Echte audio**: dat afspelen hoorbaar doorloopt tijdens het zoeken.
6. **KDE-focusgedrag**: bladeren na het verlaten van de zoekmodus terwijl
   Mixxx het actieve venster is.
7. **Je eigen kalibratie-mapping**, als je die had.
8. **Je Kubuntu-versie en Mixxx-installatie** (`~/.mixxx` of Flatpak).

> *Deze tekst is autonoom gegenereerd door een AI-agent (Claude Code).*
