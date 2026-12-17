# OPPO Photo Contest: Lovci světla

Web fotosoutěže pro Instagram. Soutěžící dají fotku na Instagram s **#OPPOLovciSvetla** a označením účtu OPPO CZ. Tým OPPO příspěvky jednou až dvakrát denně přidá do administrace. Web je ukáže v galerii a registrovaní uživatelé (ověřený e-mail) pro ně hlasují.

- Next.js 15 (App Router) + Supabase (databáze a přihlášení kódem z e-mailu), nasazení na Vercel
- Bez Instagram API: fotky se zobrazují přes oficiální vložení příspěvku z Instagramu
- Milníky výher podle počtu soutěžících (0 → Enco Air5 Pro, 50 → Watch S, 150 → Find X10)
- Ochrana hlasování: ověřený e-mail, blokace jednorázových e-mailů, limit hlasů z jedné IP, volitelná captcha (Cloudflare Turnstile), přehled podezřelých hlasů a jejich rušení v administraci

## Stránky

| Adresa | Co tam je |
| --- | --- |
| `/` | Úvod: jak se zapojit, milníky, ceny, nejnovější fotky, termíny |
| `/galerie` | Všechny fotky, filtr #ShotOnOPPO, řazení podle hlasů |
| `/foto/[id]` | Detail fotky s hlasováním a sdílením (tento odkaz soutěžící posílají kamarádům) |
| `/zebricek` | Pořadí podle hlasů |
| `/prihlaseni` | Přihlášení e-mailem (6místný kód) |
| `/pravidla` | **Návrh** pravidel, před spuštěním doplnit a nechat zkontrolovat |
| `/admin` | Přehled všech akcí (soutěž, photo walk, dotazníky, ukázka novinek) se stavem a čísly; menu vlevo vede na jednotlivé akce |
| `/admin/soutez` | Lovci světla: přidávání příspěvků, skrývání, mazání, exporty CSV |
| `/admin/hlasy` | Kontrola hlasů: hlasy podle IP, skoky za hodinu, rušení hlasů |
| `/photowalk` | Skrytá stránka photo walku s Martinem Rakem: přihláška, volná místa, program, mapa (bez odkazu v menu, mimo vyhledávače) |
| `/admin/photowalk` | Přihlášky na photo walk: potvrzení místa, uvolnění, odmítnutí, export CSV |
| `/dotaznik` | Dotazník o širokých telefonech: jen klikání, jedna otázka na obrazovku, na konci volitelná pozvánka na osobní setkání (bez hlavičky a patičky soutěže) |
| `/admin/dotaznik` | Odpovědi z dotazníku: grafy, filtry, zdroje odkazů, kandidáti na setkání, tabulka, export CSV |
| `/setkani` | Skrytá stránka pozvánky na uzavřenou ukázku novinek: host odpoví přes osobní odkaz z e-mailu (mimo vyhledávače) |
| `/setkani/pripominka` | Druhé potvrzení účasti z připomínky |
| `/admin/setkani` | Hosté ukázky novinek: seznam, rozeslání pozvánek a připomínek, odpovědi, export CSV |

Administrace má vlevo nahoře přepínač **CZ | EN**. Volba se drží v cookie `admin_lang` (rok) a v angličtině je celé rozhraní, hlášky po akcích, otázky a možnosti v grafech dotazníků i export CSV. Volné odpovědi respondentů a e-maily hostům zůstávají česky, veřejné stránky se nemění. Anglické názvy otázek jsou v `lib/survey-en.ts` (klíčem je český text, chybějící překlad se ukáže česky).

## Spuštění krok za krokem

### 1. Supabase (databáze a přihlášení)

1. Založ projekt na [supabase.com](https://supabase.com), region ideálně Frankfurt (EU).
2. **SQL Editor** → vlož obsah `supabase/schema.sql` → Run.
3. **Authentication → Sign In / Providers → Email**: nech zapnuté.
4. **Authentication → Emails → Templates**: v šablonách **Confirm signup** i **Magic Link** nahraď text odkazu kódem, například:
   ```html
   <h2>Tvůj kód pro hlasování v soutěži Lovci světla</h2>
   <p style="font-size:28px;font-weight:bold;letter-spacing:4px">{{ .Token }}</p>
   <p>Kód opiš na webu soutěže. Platí jednu hodinu.</p>
   ```
   Kód místo odkazu je schválně: lidé přicházejí z Instagramu a e-mail často otevřou v jiném prohlížeči, kde by odkaz nefungoval.
5. **Authentication → Emails → SMTP Settings**: nastav vlastní SMTP (firemní, Brevo, Resend…). Vestavěné odesílání v Supabase má velmi nízký limit e-mailů za hodinu a je jen na testování.
6. **Authentication → Rate Limits**: po nastavení SMTP zvyš limit e-mailů za hodinu (např. 200+).
7. **Authentication → URL Configuration**: Site URL = adresa webu.
8. **Project Settings → API Keys**: zkopíruj URL projektu, veřejný klíč (anon / publishable) a tajný klíč (service_role / secret).

### 2. Proměnné prostředí

Zkopíruj `.env.example` do `.env.local` (lokálně) nebo je vlož do Vercelu (Settings → Environment Variables):

| Proměnná | Význam |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | URL projektu Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | veřejný klíč (anon / publishable); funguje i `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` z integrace Vercel ↔ Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | tajný klíč (service_role / secret), nikdy ho nedávej do prohlížeče; funguje i `SUPABASE_SECRET_KEY` z integrace |
| `NEXT_PUBLIC_SITE_URL` | adresa webu bez lomítka na konci; na Vercelu nepovinné, bez ní se použije produkční doména projektu |
| `NEXT_PUBLIC_IG_HANDLE` | instagramový účet OPPO CZ bez @ |
| `ADMIN_EMAILS` | e-maily (oddělené čárkou), které smí do `/admin` |
| `SURVEY_ADMIN_EMAILS` | volitelné: e-maily, které smí jen do `/admin/dotaznik` (kolegové na vyhodnocení dotazníku) |
| `VOTE_SALT` | náhodný dlouhý řetězec pro anonymizaci IP adres |
| `VOTES_PER_IP_PER_HOUR` | max. hlasů z jedné IP za hodinu (výchozí 40; sdílené Wi-Fi a mobilní sítě mají jednu IP pro víc lidí) |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | volitelné: captcha Cloudflare Turnstile při přihlášení |

### 3. Vercel

1. Na [vercel.com](https://vercel.com) → Add New → Project → importuj toto repo.
2. Vlož proměnné prostředí z kroku 2 a dej Deploy.
3. Volitelně připoj vlastní doménu a uprav `NEXT_PUBLIC_SITE_URL` i Site URL v Supabase.

### 4. Před spuštěním

- [ ] `lib/config.ts`: zkontroluj termíny, hashtagy, výhry a limit fotek
- [ ] `app/pravidla/page.tsx`: doplň pořadatele a místa v [hranatých závorkách], nech zkontrolovat právníkem
- [ ] přihlas se na webu svým admin e-mailem a otevři `/admin`
- [ ] zkus přidat testovací příspěvek, zahlasovat a pak ho smazat

## Photo walk (skrytá stránka /photowalk)

Přihláška na photo walk s Martinem Rakem. Odkaz na `/photowalk` je jen v pozvánce e-mailem, web na stránku nikde neodkazuje a vyhledávače ji neindexují.

Jak to funguje:

1. Člověk vyplní jméno, e-mail, telefon a jaký má telefon (OPPO nebo OnePlus a model). Přijde mu e-mail, že je přihláška u nás.
2. V `/admin/photowalk` přihlášku potvrdíš tlačítkem **Potvrdit místo**. Zaplní se jeden čtvereček (na webu i v adminu) a účastníkovi odejde potvrzovací e-mail s programem, mapou a pozvánkou do kalendáře (příloha `.ics` a odkaz do Google Kalendáře).
3. Když je potvrzených 12 míst, další přihlášky se zapisují jako náhradníci. Místo jde kdykoli uvolnit (**Uvolnit místo**).

Spuštění:

1. **Supabase → SQL Editor**: vlož obsah `supabase/photowalk.sql` → Run (založí tabulku `photowalk_signups`).
2. **Vercel → Settings → Environment Variables**: doplň SMTP pro odesílání e-mailů. Použij stejnou schránku, ze které Supabase posílá přihlašovací kódy (Supabase → Authentication → Emails → SMTP Settings):

   | Proměnná | Význam |
   | --- | --- |
   | `SMTP_HOST` | např. `smtp.forpsi.com` |
   | `SMTP_PORT` | `465` (SSL) nebo `587` |
   | `SMTP_USER`, `SMTP_PASS` | přihlášení ke schránce |
   | `MAIL_FROM` | odesílatel, např. `OPPO Česko <ahoj@opposoutez.cz>` (výchozí je `SMTP_USER`) |
   | `MAIL_REPLY_TO` | nepovinné, kam chodí odpovědi (výchozí `ahoj@opposoutez.cz`) |
   | `PHOTOWALK_NOTIFY_EMAILS` | nepovinné, e-maily (oddělené čárkou), kterým přijde upozornění na každou novou přihlášku |
   | `PHOTOWALK_ADMIN_EMAILS` | nepovinné, e-maily (oddělené čárkou), které smí jen do `/admin/photowalk`, ne do zbytku administrace. Kdo je v `ADMIN_EMAILS`, má přístup i sem |

3. Redeploy. Admin ukáže červené upozornění, dokud SMTP chybí.

Datum, kapacita, uzávěrka přihlášek, program a zastávky jsou v `lib/config.ts` (`PHOTOWALK`). Obrázky jsou v `public/img/photowalk/`, verze pro e-maily v `public/img/photowalk/email/` (používá je i pozvánka).

## Uzavřená ukázka novinek (skryté stránky /setkani)

Pozvánka na uzavřenou ukázku dvou nevydaných telefonů (vývojové vzorky) pro vybrané hosty. Texty novinky nepojmenovávají, říkají jen, že jde o něco, co zatím skoro nikdo neviděl. Stránky nejsou nikde odkázané, vyhledávače je neindexují (`noindex` a `robots.txt`) a bez osobního odkazu z e-mailu se na ně nedá dostat.

Jak to funguje:

1. V `/admin/setkani` vložíš hosty (každý na řádek, stačí e-mail), případně jedním tlačítkem přidáš účastníky photo walku nebo zájemce o setkání z dotazníků.
2. **Poslat pozvánku**: každý host dostane e-mail s osobním odkazem na `/setkani`, kde jedním klepnutím odpoví **Ano, přijdu** / **Nemůžu**.
3. Pár dní před akcí **Poslat připomínku**: odejde jen těm, kdo řekli ano. Ti na `/setkani/pripominka` potvrdí ještě jednou, nebo účast zruší.
4. Platí vždy poslední odpověď. Kdo se ozve telefonem, tomu odpověď nastavíš v adminu (Označit: přijde / nepřijde). Export hostů je v CSV.

**Dohoda o mlčenlivosti (NDA).** Kdo potvrdí účast, toho web hned přesměruje na `/setkani/nda?t=…`: doplní jméno, datum narození a místo, přečte si dohodu a podepíše se prstem nebo myší. Uloží se podpis (PNG), čas, IP, prohlížeč a SHA-256 otisk znění a údajů (`setkani_nda`). Podepsané PDF (`lib/nda/pdf.tsx`, `@react-pdf/renderer`, font OPPO Sans v `lib/nda/fonts`) odejde hostovi a na `SETKANI_NOTIFY_EMAILS`, host si ho stáhne na `/setkani/nda/pdf?t=…` a admin v `/admin/setkani` (krok 4: žádost o podpis, tisk nepodepsaných, prázdná dohoda). Znění je v `lib/nda/text.ts` slovo od slova podle Wordu; tam se nastavuje i kdo podepisuje za JSwin, e-mail pro dotazy a věta o širokém formátu. Potřebuje jednou `supabase/setkani-nda.sql`.

Pozvánku jde poslat i přes Brevo (stejně jako u photo walku): v `/admin/setkani` stáhneš **HTML pro Brevo**. Odkazy v něm nesou e-mail kontaktu `{{ contact.EMAIL }}` (Brevo ho doplní samo, i ve verzi zdarma) a je v něm odkaz na odhlášení `{{ unsubscribe }}`. Host na `/setkani?e=…` jen jednou klepne na Ano, přijdu / Nemůžu. Kdo přijde bez e-mailu v odkazu (přeposlaný nebo useknutý odkaz), vyplní jméno a e-mail ve formuláři. Kdo už je v seznamu, tomu se odpověď jen zapíše; kdo ne, přidá se se štítkem „přes odkaz“. Kdo řekne ano, tomu přes SMTP hned odejde potvrzení s osobním odkazem (může v něm odpověď změnit) a připomínka se pak posílá z adminu jako obvykle.

Odkazy v e-mailech nic neukládají samy o sobě (e-mailové skenery odkazy otevírají), odpověď se uloží až po klepnutí na tlačítko na stránce. Testovací e-maily z adminu otevřou ukázkovou stránku `?t=ukazka`, která nic neukládá.

Spuštění:

1. **Supabase → SQL Editor**: vlož obsah `supabase/setkani.sql` → Run (tabulka `setkani_invites`).
   Pro sledování otevření spusť i `supabase/setkani-sledovani.sql` (čtyři sloupce: kdy host poprvé otevřel pozvánku a připomínku, tj. načetl se neviditelný obrázek v e-mailu, a kdy poprvé otevřel svou stránku z odkazu). Admin pak u každého hosta ukáže časy otevření. Je to orientační: iPhone a Mail na Macu načítají obrázky předem, Outlook je často blokuje.
2. E-maily jdou přes stejné SMTP jako photo walk. Přístup do adminu mají stejní lidé jako do `/admin/photowalk` (`ADMIN_EMAILS` a `PHOTOWALK_ADMIN_EMAILS`).
3. Nepovinné: `SETKANI_NOTIFY_EMAILS` (jinak se použije `PHOTOWALK_NOTIFY_EMAILS`) pro upozornění, když si host odpověď rozmyslí nebo když přijde nová odpověď přes společný odkaz.

Datum, čas, místo, telefon a poznámka o focení vzorků jsou v `lib/config.ts` (`SETKANI`).

## Lokální vývoj

```bash
npm install
npm run dev
```

Bez vyplněného Supabase běží web v ukázkovém režimu s vymyšlenými daty (jen při `npm run dev`).

## Denní práce moderátora

1. Na Instagramu projdi hashtag **#OPPOLovciSvetla** a záložku **Označení** na profilu OPPO CZ.
2. Pro každý vhodný příspěvek: zkopíruj odkaz (… → Kopírovat odkaz) a v `/admin/soutez` ho vlož spolu se jménem autora. Zaškrtni #ShotOnOPPO, pokud ho má v popisku.
3. Administrace hlídá limit (1 fotka týdně, max 3 na osobu) a upozorní na duplicity.
4. Kdo dal fotku jen na Instagram a nesplňuje pravidla (soukromý účet, album, mimo téma), tomu napiš komentář.
5. Jednou denně mrkni do `/admin/hlasy` na podezřelé skoky.

Milník počítá počet různých instagramových účtů se schválenou fotkou.

## Písmo

`public/fonts/OPPOSans.woff2` je OPPO Sans 4.0 zmenšené na latinku. Pokud máte oficiální soubor písma od OPPO, nahraďte ho (stejný název souboru).

## Dotazník o širokých telefonech (/dotaznik)

Dotazník pro zákazníky, fanoušky, média a influencery. Jen klikání, nejvýš 5 minut, 25 otázek v pěti částech: tvar (klasický A, široký B, široký skládací C), cena, paměť a RAM, nákup a pár otázek o respondentovi. Na konci jsou nepovinné volné odpovědi a otázka, jestli chce respondent pozvat na osobní setkání. Kdo řekne ano, musí vyplnit e-mail a dát souhlas. Lidem do 18 let se kontakt nenabízí.

- Otázky, možnosti a krátké názvy sloupců jsou na jednom místě: `lib/survey.ts`. Hodnoty (`value`) se ukládají do databáze, popisky (`label`) jde měnit kdykoli.
- **Zdroj odkazu:** každý influencer nebo médium dostane vlastní odkaz, třeba `/dotaznik?src=petr` nebo `?utm_source=newsletter`. V adminu je přehled podle zdrojů a filtr.
- Rozepsaný dotazník si prohlížeč pamatuje, takže se po zavření dá dokončit. Po odeslání ukáže „váš příští telefon“ a tlačítko na sdílení.
- Ochrana: skryté pole proti robotům a nejvýš 30 odpovědí z jedné IP za hodinu.

Zprovoznění:

1. V Supabase v **SQL Editoru** spusť `supabase/dotaznik.sql` (vytvoří tabulku `survey_responses`).
2. Volitelně přidej do Vercelu `SURVEY_ADMIN_EMAILS` pro kolegy, kteří mají vidět jen odpovědi z dotazníku.
3. Otevři `/admin/dotaznik`. Export do CSV otevřeš v Google Sheets (Soubor, Importovat) nebo v Excelu.

### Anketa (`/dotaznik/anketa`)

Kratší testovací anketa vedle hlavního dotazníku. Otázky a větvení jsou v `lib/survey-anketa.ts`: podle toho, jestli člověk o širokých telefonech slyšel a jestli ho zajímají, dostane jednu ze tří cest (`anketaFlow`). Server ukládá jen otázky z cesty, kterou člověk opravdu prošel. Odpovědi mají slug `wide-2026-anketa-2`; první verze ankety (`wide-2026-anketa`) zůstává v adminu jako „Anketa, 1. verze“ (`lib/survey-anketa-v1.ts`).

Na konci ankety je jedno pole pro e-mail a dvě samostatná zaškrtnutí: pozvánka na osobní setkání (jen pro ty, kdo u setkání odpověděli „Ano“ nebo „Možná“) a novinky OPPO. E-mail pro setkání a čas souhlasu jsou v `open_answers.meet_contact` a `meet_consent_at`; sloupce `email` a `contact_consent` zůstávají vyhrazené pro novinky.

### Nepovinné novinky v anketě

Odběr novinek OPPO je nepovinný. Bez zaškrtnutí se e-mail pro novinky neuloží; se zaškrtnutím je potřeba platný e-mail, zaškrtnutí je zároveň samostatný souhlas. E-mail a souhlas se neukládají do konceptu v prohlížeči. Při odmítnutí server ignoruje i dříve vyplněný e-mail.

Používají se existující sloupce `survey_responses.email` a `contact_consent`, s účelem odlišeným slugem ankety. Znění, verze a čas souhlasu jsou v `open_answers.newsletter_consent_text`, `newsletter_consent_version` a `newsletter_consent_at`. Kontakty jsou v administraci ankety a v CSV včetně záznamu souhlasu. Není potřeba SQL migrace. Změna sbírá přihlášky; automatické rozesílání ani přenos do externího newsletterového nástroje nezavádí. Žádosti o ukončení odběru se vyřizují přes kontaktní e-mail uvedený v souhlasu.

Validaci kontaktu a ukládání obou větví serverové akce ověřuje `npm run test:survey`.
