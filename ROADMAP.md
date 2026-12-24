# Entwicklungsplan

## Version 0.53.0 – Die Umkleide sagt Ja oder Nein

- [x] Umkleide-Urteil: Foto im Laden, Outfits aus dem Kleiderschrank, Preis in Arbeitsstunden
- [x] Doppelkauf, dünner Schrank, fehlendes Netz und falsche Erkennung abgefangen
- [x] Farbharmonie, Outfit-Kacheln und Foto-Speichern je nur noch einmal im Code

## Version 0.52.0 – Die Suche zeigt zuerst, was gut aussieht

- [x] Suchtreffer: reine Produktfotos vor Fotos mit Models, geprüft an den kleinen Vorschauen

## Version 0.51.1 – Auch die alten Stücke ohne weissen Kasten

- [x] Stücke aus früheren Versionen nach dem Start einmal ohne KI freistellen

## Version 0.51.0 – Kleider ohne weissen Kasten, feste Designregeln

- [x] Produktfotos auf dem Gerät freistellen, ohne KI und ohne Kontingent
- [x] Regeln in design/REGELN.md, geprüft von `npm run design` und in der CI
- [x] Titel der Einkaufsideen in der App-Schrift statt in Georgia

## Version 0.50.0 – Aufgeräumt

- [x] App.tsx in Home, Kleiderschrank, Stück und Profil aufgeteilt, ein gemeinsamer Foto-Ablauf statt zwei
- [x] Eigene Angaben gewinnen gegen die KI, Fotos über der Grenze gehen nicht mehr still verloren
- [x] Ein Drittel des CSS war tot und ist weg, die Ansichten sind unverändert
- [x] 20 Schönheitsfehler aus dem Rundgang durch alle Ansichten behoben
- [ ] Präferenzen beim Google-Abgleich pro Feld vereinen statt letzte Änderung gewinnt
- [ ] Unvollständige Datensätze (ohne Jahreszeiten oder Stile) abfangen
- [ ] Die drei CSS-Dateien auf eine Schichtung zusammenführen

## Version 0.49.0 – Knopf, schnelles Erfassen, bessere Vorschläge

- [x] Knopf trägt, was die Vorhersage verlangt (Home, Wetter, leerer Kleiderschrank)
- [x] Speichern ohne auf die KI zu warten, Kamera direkt fürs nächste Foto
- [x] Vorschläge nach Wetter, Abwechslung und Farben neu gewichtet, Tauschen lernt mit
- [x] Acht Fehler behoben, vier davon im Google-Abgleich
- [ ] Am echten iPhone prüfen: Kameraknopf, Abgleich auf zwei Geräten, Seitenanimation
- [ ] Such-Worker gegen fremde Nutzung begrenzen (Kontingent 250 Suchen pro Monat)

## Version 0.48.2

- [x] Scrollbalken ausgeblendet, Markieren ausserhalb von Eingabefeldern aus

## Version 0.48.1

- [x] Gewählter Daumen gefüllt

## Version 0.48.0

- [x] Bis zu drei Accessoires pro Outfit (Art aus dem Namen, Ringe/Armbänder doppelt erlaubt)
- [x] Accessoire-Reihe unter der Outfit-Tafel

## Version 0.47.0

- [x] Shirt und Pullover als Schichten (KI, Name, Bearbeiten, Generator, Tauschen, Selber zusammenstellen)
- [x] Büro/Abend ohne Trikot und Jogginghose (Namenserkennung)
- [x] Planung mit einem Tipp entfernen, mit Rückgängig

## Version 0.46.1

- [x] Erster Start mit echten Produktfotos (ohne Person), beim Hinzufügen gespeichert und mit kostenloser KI freigestellt
- [x] Plus in der Leiste als runde Kapsel
- [x] Kategorienzeile im Profil scrollt nur seitlich

## Version 0.46.0 – Feinschliff

- [x] Wörter, Home mit „Anderes Outfit“, Stilcheck später
- [x] Erster Start, Profilbild, Nullen weg
- [x] Filterzeile, Raster, Langdruck-Menü
- [x] Suche: ändern und rückgängig
- [x] Ausrichten auf dem Gerät (ohne KI-Kontingent)
- [x] Zurück, Randwischen, Übergänge, Einblenden, Startbilder, Haptik, Statusleiste
- [ ] Auf dem iPhone prüfen: Kopf nicht mehr unscharf, Haptik spürbar (iOS 18 oder neuer)

## Version 0.45.1

- [x] Kein Salbei-Rahmen mehr um die ganze Seite nach dem Schliessen eines Stücks oder Tabwechsel

## Version 0.45.0 – Wäsche-Fehler, Freistellen, Farbe, Symbole

- [x] Absturz nach „In die Wäsche legen“ auf dem iPhone (unlesbares altes Foto) behoben
- [x] Neu freistellen im Stück
- [x] Farbe aus Titel/Suche und Freistellung statt Bildmitte
- [x] TikTok-artige Symbole in der Tab-Leiste
- [ ] Auf dem iPhone bestätigen: Wäsche und Favorit ohne Fehler

## Version 0.44.0 – Aufgeräumt nach dem iPhone-Test

- [x] Erklärtexte auf Home und im Profil entfernt, Einstellungen nur im Profil
- [x] Wetter und Datum optisch auf einer Linie
- [x] Kreisdiagramm für das Journal, gefülltes Profil-Symbol
- [x] Lücke unter der Tab-Leiste bei kurzen Ansichten (Mindesthöhe der Seite); auf dem iPhone noch bestätigen

## Version 0.43.0 – Ruhigeres Home

- [x] Datum und Wetter kleiner, Looktitel als einziges grosses Element
- [x] Zusammenstellen kürzer: drei Reihen, Jacke und Accessoire zuschaltbar

## Version 0.42.0 – Selber zusammenstellen

- [x] Reihen wischen auf Home (Jacke, Oberteil/Kleid, Hose, Schuhe, Accessoire), Speichern und Für heute
- [x] Gefundene Shop-Bilder mit kostenloser KI gleich freistellen

## Umzug zu GitLab und Cloudflare (9. November 2026)

- [x] Code privat auf GitLab
- [x] App bei Cloudflare unter mystyle.hahntim518.workers.dev
- [x] Online-Suche live mit echtem SerpApi-Schlüssel
- [ ] Tim: neue Adresse bei Google (OAuth) eintragen, dann Anmeldung und Drive-Abgleich live prüfen

## Version 0.41.0 – Home, Plus, Profil

- [x] Untere Leiste Home · + · Profil, flach und vollbreit (youtube.com als Vorbild)
- [x] Home = Tageslook plus Weitere Looks (früher Heute und Looks)
- [x] + öffnet ein Blatt von unten: Foto aufnehmen, Galerie, Online suchen, ohne Foto
- [x] Profil mit Name (Google-Konto oder selbst gewählt), Zahlen, Kleidung und Outfits; Journal oben rechts
- [x] Home weiter beruhigen (0.43.0)

## Version 0.40.0 – Kleidung online suchen

- [x] Suche in der Garderobe mit beliebten Suchen; Ergebnisse aus der Google-Bildersuche (SerpApi, gratis 250 pro Monat)
- [x] „Hinzufügen“ legt das Stück mit Bild, Kategorie, Farbe und Marke direkt ab; unklare Kategorie öffnet den Editor
- [x] Eigener Cloudflare Worker hält den Schlüssel geheim und lädt die Bilder (server/search-worker)
- [x] SerpApi- und Cloudflare-Konto, Worker eingerichtet (9. November 2026)

## Version 0.39.0 – Schwarz & Salbei

- [x] Designsprache von Fits im eigenen Layout: echtes Schwarz, graue gefüllte Flächen, Weiss nur für die Hauptaktion
- [x] Salbei `#9fc4a3` als eigener Akzent
- [x] Freigestellte Kleider schweben ohne Kachel; Garderobe dreispaltig nur mit den Kleidern
- [x] Tab-Leiste und Kopf-Icons als schwebende Kapseln; Filter als Wörter mit weisser Pille
- [ ] Echter Test auf dem iPhone mit eigenen freigestellten Fotos

## Version 0.38.0 – Charcoal & Sand

- [x] Dunkles Design C (Charcoal `#232325`, Sand `#d9c8a9`), immer dunkel; Claude-Look im Branch `backup/design-0.37.0-claude`
- [x] Grund mit feinen Streifen und weichen Sand-Flecken; Karten und Leisten ohne Schatten und Unschärfe
- [x] Keine Box in der Box: Look-Tafel, Detail-Fakten, Kalendertag, Stilgespräch, Wetter flach
- [x] Konzentrische Ecken, grössere Look-Bilder und grosser Look-Titel, Namen direkt auf dem Bild
- [x] Unnötige Texte und Badges entfernt (Legenden, Untertitel, „Für dich zusammengestellt“, „4 Teile“, „Ohne Wetter“, „Offen“, „Pflichtfeld“, Farbbilanz, Zähler 0, leere Kategorien)
- [x] Echte Kleidungs-Icons (Phosphor) statt eigener Zeichnungen
- [ ] Echter Test auf dem iPhone

## Version 0.37.0 – Aussortieren, Wärme, mehr Varianten

- [x] Aussortieren statt Löschen: Tragetage, Looks und Bewertungen bleiben, das Stück verschwindet aus Vorschlägen; Filter „Aussortiert“ zum Zurückholen oder endgültigen Löschen; in Sicherung und Abgleich enthalten
- [x] Wärme (Leicht, Mittel, Warm) im Editor und aus der Foto-KI; passt zum Wetter und macht „Wärmer“ genauer (dicke statt dünner Jacke)
- [x] „Weitere Variante“ blättert beim Verfeinern durch bis zu fünf Alternativen
- [x] Ältere Bewertungen zählen leicht weniger (nach einem Jahr 80 %)
- [ ] WebKit-Lauf auswerten und echte Safari-Fehler beheben

## Version 0.36.0 – Befunde aus der externen Code-Prüfung

- [x] Bewertungen gelten pro Anlass: Gefällt für Alltag und passt nicht fürs Büro überschreiben sich nicht mehr (Schlüssel mit Anlass, Datenbankversion 7 stellt alte Einträge um, Sicherungen und Google-Abgleich lesen beide Formen)
- [x] Ein Tragetag speichert seinen eigenen Anlass; ein als Alltag gespeicherter Look wird an einem Büro-Tag nicht mehr als Alltag geführt
- [x] KI-Foto-Schritte einzeln: Erkennung und Freistellung haben je ein eigenes Zeitlimit, fertige Ergebnisse werden sofort übernommen und gehen bei einer Zeitüberschreitung des anderen Schritts nicht verloren; „Original verwenden“ schon während des Laufs
- [x] Prüfung auf GitHub: Servertests des eigenen KI-Servers (ohne Modell) und ein WebKit-Lauf (vorerst nur informativ)
- [x] Entscheidung 29.10.2026: Stücke werden aussortiert statt gelöscht (umgesetzt in 0.37.0)

## Version 0.35.0 – Claude-Look mit Apple-Aufbau

- [x] Backup des Journal-Designs im Branch `backup/design-0.34.1-journal`
- [x] Nur Hellmodus; Anthropics Markenfarben (Dark, Light, Orange nur für Flächen, Light/Mid Gray)
- [x] Lucide-Symbole mit dünnen runden Strichen wie im Claude-Design-System; Systemschrift mit Dynamic Type
- [x] Apple-Aufbau: Materialleisten, Tab-Leiste mit Symbolen und oranger Kapsel, Segmente, Schalter, gruppierte Karten, sofortiges Feedback beim Drücken
- [x] Chat wie bei Claude: eigene Nachrichten als graue Blase, Antworten ohne Blase
- [x] Sheets auf Federn (`src/spring.ts`): folgen dem Finger, übernehmen den Schwung, Gummiband, gleicher Weg hinaus; Schliessen wirkt sofort; ungespeicherte Änderungen geschützt; abgelehntes Schliessen federt zurück
- [x] Tageswischen federt mit Wurf-Projektion und Gummiband
- [x] Kontrolle: Datum passt sich jeder Schrift an (auch der breiteren auf GitHub), Foto-Buttons und Verfeinern-Reihe brechen auf kleinen Bildschirmen um, Kategorie-Reihe ohne Überlauf bei 320 px, Chips mit 44-px-Tippfläche, Mindestgrösse 11,5 px, Links im Text unterstrichen, Aufklapp-Pfeile sichtbar, leerer Chat ohne Lücke, ungenutzte Schriften (≈ 160 KB) entfernt, Endlosschleife des Datums bei „Bewegung reduzieren“ behoben
- [ ] Echter Test auf dem iPhone (Gefühl der Federn, Dynamic Type)

## Version 0.34.1 – Datenschutz und Nutzungsbedingungen

- [x] Öffentliche Seiten `datenschutz.html` und `nutzungsbedingungen.html` für den Google-Zustimmungsbildschirm, verlinkt in den Einstellungen.
- [x] Google-App veröffentlicht; echter Test mit mehreren Geräten am 28.10.2026: Anmeldung klappt, Kleiderschrank überall gleich (Tim).

## Version 0.34.0 – bessere Outfitauswahl

- [x] Kleiderordnung pro Anlass: Büro und Abend bevorzugen elegante Teile und werten Sportliches ab, Freizeit lockere; Alltag lässt jeden Stil zu, damit eigene Stilvorlieben gelten
- [x] Jahreszeit aus Wetter oder Datum: passend markierte Teile bevorzugt, unpassende leicht abgewertet
- [x] Zweitfarben: ein Teil, das eine Farbe aus einem Muster aufgreift, wird belohnt; zwei gemusterte Teile zusammen abgewertet
- [x] In den letzten 180 Tagen zusammen getragene Paare gelten als bewährt (schwächer als ein Daumen hoch)
- [x] Gründe unter „Warum diese Kombination?“ nennen die neuen Regeln

## Version 0.33.0 – Zweitfarben und Google eingerichtet

- [x] Hauptfarbe plus bis zu drei Zweitfarben pro Stück; im Detail sichtbar, im Chat als Hinweis, in Sicherung und Abgleich (Format 8, optional validiert). Vorschläge richten sich weiter nach der Hauptfarbe
- [x] Öffentliche Google-Client-ID eingetragen: „Mit Google anmelden“ ist sichtbar (das Client-Secret wird nicht gebraucht und nicht gespeichert)
- [x] Echter Test mit Google-Konto auf mehreren Geräten (28.10.2026, siehe 0.34.1)

## Version 0.32.0 – Auf allen Geräten mit Google

- [x] Entscheidung: Google Drive (App-Ordner) für alle; jede Person mit eigenem Konto
- [x] Anmeldung per Weiterleitung (ohne Popup, ohne Google-Skript), Token nur auf dem Gerät
- [x] Drei-Wege-Abgleich (Gerät, Drive, letzter gemeinsamer Stand): neuere Änderungen gewinnen, Löschungen kommen nicht zurück, Änderungen nach fremden Löschungen bleiben erhalten
- [x] Fotos einzeln per Prüfsumme, nur einmal hochgeladen; noch fehlende Fotos werden abgewartet statt Stücke zu verlieren
- [x] Automatisch beim Start, beim Zurückkehren, alle 5 Minuten und nach Änderungen; abgelaufene Anmeldung wird nur beim App-Start erneuert

## Version 0.31.0 – Bilder ziehen und einsetzen

- [x] Bild aus einem anderen Browserfenster in die App ziehen: ein Bild öffnet „Neues Stück“, mehrere den Stapel, im offenen Editor ersetzt es nur das Foto; nichts wird vorher heruntergeladen
- [x] Gesperrte Webbilder (ohne Freigabe der Seite) werden verständlich erklärt, mit Ausweg „Bild kopieren“ und Einsetzen (Cmd/Strg+V oder Knopf im Editor, auch auf dem iPhone)
- [x] Ein daneben fallendes Bild kann die App nie verlassen oder ungespeicherte Eingaben verwerfen

## Version 0.30.1 – Wetter im Kopf von Heute

- [x] Lange Wetterwörter und Orte („Regenschauer · Mein Standort“) liefen ins Datum: Wetter jetzt in zwei kurzen Zeilen, das Datum wird nur bei langen Monaten etwas kleiner; Regressionstest bei 320 bis 430 px

## Version 0.30.0 – Fehlerprüfung von A bis Z

- [x] Stand 0.29.0 als Branch `backup/before-0.30.0` sichern
- [x] Ganze App mit Testdaten und leer bei 390 px durchgeklickt (jede Ansicht, jedes Fenster), Schriftgrössen, Überlappungen, Touch-Ziele und Texte gemessen
- [x] Heute nach Entwurf: „Heute getragen“ unter der Tafel, danach „Im Journal vermerkt · Rückgängig“ (stellt Tag, Wäsche und neu angelegten Look exakt wieder her); Bewertung „Wie gefällt dir der Look?“ mit Gründen direkt darunter statt eigenem Fenster; leerer Tag mit grossem Datum
- [x] Tafel: einzelnes letztes Teil in breiter Kachel mit Bild neben der Beschriftung statt winzigem Foto; keine Wäsche-Markierung auf bereits getragenen Tagen
- [x] Wetter-Fenster ohne doppelten Titel und zweiten Schliessen-Knopf
- [x] Garderobe nach Entwurf: Kachel mit kleinem Herz und „Marke · N× getragen“; Detail mit Bild links, grosser Tragezahl, Angaben als Zeilen, „Passt gut zu“, Wäsche und Herz
- [x] Journal-Tag nach Entwurf: Farbstreifen und eine Zeile statt Datumsfeld und Mini-Fotos; Einkaufsberatung mit Bedingungen und Budgetzeile
- [x] Gespeicherte Looks heissen nach ihren Farben („Grün & Grau“) statt „Alltag · 4 Stücke“; „Zuletzt getragen“ sortiert jetzt wirklich nach dem letzten Tragetag
- [x] Mehrere Fotos ohne KI-Freigabe: kein automatisches Gerätemodell mehr, Speichern sofort möglich; mit KI „KI überspringen“
- [x] Falsche Texte korrigiert: Chat-Datenschutzhinweis (Fotos werden gesendet), entfernter Online-Stylist, „Anderer Look“, Saison-Auswahl, „Kalender“; „1 Gesprächsrunde“
- [x] Lesbarkeit: keine Fliesstexte unter 11,5 px, kleine Bedienelemente mit 44-px-Tippfläche, kein hängender Hover nach Antippen

## Version 0.29.0 – Minimal nach Entwurf

- [x] Stand mit allen Funktionen als Branch `backup/journal-0.28.0-full` sichern
- [x] Claude-Design-Export (`MyStyle App.dc.html`, Classical) als Vorgabe: Schriften und Farben geprüft, identisch
- [x] Heute: Verfeinern (Wärmer · Ruhiger · Ähnlich) als Vorschau direkt auf der Tafel mit „neu“-Markierung, Übernehmen/Verwerfen; Wetter rechts nur für heute, sonst „Zu heute“
- [x] Looks als eine Seite: Anlass, „Aus der Garderobe vorschlagen“, Speichern / Für heute; gespeicherte Looks mit „Für heute“
- [x] Entfernt: Suche, Sortierung, Auswertung, Packliste, Preisfeld, Online-Stylist, Anderer Look, Look speichern auf Heute, Tagespfeile und Tageskalender auf Heute, Vorlieben-Editor, Saison/Stil/Accessoire in Looks, Sicherungserinnerung, Speicherdetails, KI-Dateien-Verwaltung, „Was du wirklich trägst“, Regal und „Ein Stück ergänzen“ auf Heute, Kalender-Reiter in Looks
- [x] Daten bleiben vollständig erhalten und gesichert; alte Saison-/Stilfilter wirken nicht mehr unsichtbar

## Version 0.28.0 – Garderobenjournal

- [x] Stand 0.27.0 als Branch `backup/design-0.27.0` sichern
- [x] Design aus Claude Design (Classical) übernommen: Cormorant Garamond/Lora lokal, Haarlinien, Goldakzent, umrandete Buttons
- [x] Navigation I–IV (Heute, Garderobe, Looks, Journal), Einstellungen über das Zahnrad
- [x] Tageslook als Abbildungstafel, Farbringe in Woche und Monat, Farbbilanz, Looks als Farbstreifen
- [x] Journal mit Kalender, Monatsstatistik, lange nicht getragenen bzw. zuletzt hinzugefügten Stücken, Shopping und Sicherung
- [x] Fotos verschwinden nicht mehr beim Favorisieren oder Wäschewechsel (unveränderte Fotos behalten ihre Bildadresse)
- [x] „Ein Stück ergänzen“ wieder auf Heute
- [x] „Lange nicht getragen“ wieder auf Heute, Reiter „Kalender“ wieder in Looks; „Warum diese Kombination?“ standardmässig zugeklappt
- [x] Alte Design-Schichten (editorial, luxe, store) entfernt; nur noch styles.css und journal.css, optisch identisch geprüft

## Version 0.27.0 – Store-Design

- [x] Stand 0.26.0 als Branch `backup/design-0.26.0` sichern
- [x] Aufbau des Apple Store übernommen: weisse Karten, grosse Titel
- [x] Nur zwei Hauptfarben: Off-White und das Burgund des neuen iPhone; Serif-Titel wie bei Claude
- [x] Kategorien als Bildreihe, zweifarbige Abschnittsüberschriften, Kleidung wie Produktfotos auf Weiss

## Version 0.26.0 – Ersatz-KI, mehrere Fotos, weniger Text

- [x] Stand 0.25.0 als Branch `backup/before-0.26.0` sichern
- [x] Ersatz-KI: Bei Limit oder Ausfall übernimmt automatisch ein zweiter Qwen3-VL-Dienst; Ratschläge ohne Bild zusätzlich über Pollinations, Freistellung über das Gerätemodell
- [x] Mehrere Fotos auf einmal hinzufügen (bis 30), nacheinander erkannt und freigestellt, vor dem Speichern prüfbar
- [x] Neue Fotos werden bei aktiver KI automatisch analysiert, eingeordnet und freigestellt; „Original verwenden“ jederzeit
- [x] Textdiät: Slogans, Datenschutz-Banner, doppelte Zählungen und Erklärsätze entfernt; Symbole für Wetter, Anlass und Saison; Illustration für leere Ansichten

## Version 0.25.0 – das Beste aus acht ähnlichen Apps

- [x] Acht Open-Source-Apps analysiert, beste und schwächste Features in docs/COMPETITOR_ANALYSIS.md
- [x] Automatische Wäsche nach typischen Tragetagen, abschaltbar
- [x] Temperaturempfinden für Jacken und Saisongrenzen
- [x] Preis und Kosten pro Tragen
- [x] Auswertung: Wert, Nutzung, Allrounder, Stücke ohne Partner, Farben, Balance
- [x] „Was passt dazu?“ im Stück-Detail
- [x] Packliste für Reisen mit möglichst wenigen Teilen
- [x] Eine KI-Freigabe für alles; Chat sieht Fotos, Notizen und Tragehäufigkeit

## Version 0.24.0 – helles Luxe-Design und Liquid-Glass-Navigation

- [x] Stand 0.23.0 als Branch `backup/design-0.23.0` sichern
- [x] Immer helles Design in warmem Elfenbein, unabhängig vom Dunkelmodus des Geräts
- [x] Header scrollt mit der Seite statt oben zu kleben
- [x] Navigation tiefer am Home-Balken, durchsichtiges Liquid Glass mit Lichtkante

## Version 0.23.0 – ruhigere Startseite und klarere Texte

- [x] Gesamtstand 0.22.0 auf Wunsch in den Branch `backup/codex-0.20.0` übernommen (Codex-Original bleibt als Commit `945aad5` in der Historie)
- [x] Startseite: doppelte Garderobe-Karte und Favoritenraster entfernt, neues Regal „Lange nicht getragen“ (nur mit bestätigten Tragetagen)
- [x] Austauschen als Symbol direkt auf dem Teil statt Textzeile
- [x] Restliche Slogans und Füllertexte ersetzt (z. B. „Mit weniger mehr du sein.“, „Ein Stück von dir“)

## Version 0.22.0 – Luxe-Design

- [x] Bisheriges Design als GitHub-Branch `backup/design-0.21.0` sichern ([Rückweg](design/LUXE.md))
- [x] Monochrome Farbwelt mit Hell-/Dunkelmodus, Systemschrift statt Serifen, Karten mit weichen Schatten
- [x] Schwebende Milchglas-Navigation mit Icons statt Nummern, transparenter Header
- [x] Grossbuchstaben-Überzeilen, Punkt-Überschriften und Slogans durch kurze, sachliche Titel ersetzen
- [x] Doppelte Kategorie-Beschriftung in Kleiderschrank-Kacheln entfernen

## Version 0.21.0 – Farbregeln, Tragestatistik und Überarbeitung

- [x] Codex-Stand 0.20.0 als GitHub-Branch sichern; Original bleibt Commit `945aad5` ([Rückweg](design/backups/RESTORE-0.21.0.md))
- [x] Generator bewertet bekannte Farbpaare (z. B. Rot/Grün schwächer, Blau/Rosa stärker), blaue Hosen als Jeansbasis und starke Stilbrüche; der wichtigste Farbgrund erscheint in „Warum diese Kombination?“
- [x] Skizzen ohne Foto in der erfassten Farbe einfärben
- [x] Tragestatistik pro Stück und Sortierung „Selten getragen zuerst“
- [x] Ausgeschalteten Online-Stylisten ohne tote Eingabefelder zeigen; Einstellungs-Symbol vom Filter-Symbol unterscheiden
- [x] Outfits, Mehr, Editor und Chat erst bei Bedarf laden (Startbundle kleiner, Offline-Precache unverändert)
- [x] Sprung zur Sicherung bleibt auch bei nachladendem Inhalt an der richtigen Stelle (vorher roter Browsertest)
- [x] Prüfprotokolle nach `docs/` verschoben

## Version 0.20.0 – gezielte Foto-KI und Tageslook-Anpassungen

- [x] Ausgangsstand als Remote-Tag `backup/before-refinements-0.19.1` sichern
- [x] Fehlgeschlagene Foto-Schritte einzeln wiederholen, gute Ergebnisse erhalten und ältere Server absichern
- [x] Freiwillige Feedbackgründe erweitern und in Sicherungsformat 8 übernehmen
- [x] Tageslook-Vorschau mit festgehaltenen Teilen und möglichst wenigen Änderungen implementieren
- [x] 259 Datentests, alle 168 Browserfälle im frischen GitHub-Gesamtlauf, zehn Serverprüfungen und neun zusätzliche Unterpfad-Browserfälle einschliesslich Offline bestanden; veröffentlichte Dateien bytegleich geprüft

## Version 0.19.1 – Foto-Erweiterungen gezielt zurücknehmen

- [x] Vollständigen Ausgangsstand als Remote-Tag `backup/before-photo-rollback-0.19.0` sichern
- [x] Automatische Fotoanalyse nach Auswahl/Aktivierung und automatische Freistellungsübernahme entfernen
- [x] Experimentellen Mehrfachscan samt exklusivem Code entfernen, gespeicherte Stücke erhalten
- [x] Manuelle Einzelbild-KI, Shopping und übrige Funktionen erhalten; aktuelle Texte anpassen
- [x] 245 Datentests und alle 159 Browserfälle im frischen GitHub-Gesamtlauf, manuelle Fotoabläufe, Shopping, echte Einzelbild-Endpunkte, Offline-Unterpfad und bytegleiche Veröffentlichung geprüft

## Version 0.19.0 – günstig und persönlich shoppen

- [x] Ausgangsstand als Remote-Tag vor Shopping-Änderungen sichern
- [x] Nachvollziehbare Freischaltung anhand von Stilprofil, Tragetagen und Bewertungen
- [x] KI-Kaufideen mit realen vorhandenen Outfit-Referenzen und eigener Freigabe
- [x] Schweizer Suchlinks mit harten Budgetgrenzen und günstigeren ersten Suchen
- [x] Dauerhaftes Budget/Sortiment und Sicherungsformat 7 mit unabhängiger Zusammenführung
- [x] 250 Datentests, alle 162 Browserfälle im frischen GitHub-Gesamtlauf, sieben zusätzliche Shopping-Fälle im Unterpfad, Offline und bytegleich geprüfte Veröffentlichung dokumentiert
- [ ] Reale Passung von Kaufideen und echtes iPhone/Safari im Alltag prüfen

## Version 0.18.0 – Kritikerprüfung und automatische Fotos

- [x] Vor Änderungen Ausgangsstand als Remote-Tag sichern
- [x] Drei Prüfrunden mit mehreren unabhängigen Perspektiven und konkreten Korrekturen
- [x] Inline-Foto-KI-Einrichtung, automatische Online-Freistellung, Original-Rückkehr
- [x] Experimenteller Mehrfachscan mit Auswahl, Originalausschnitten und atomarem Speichern
- [x] Entwurfschutz, Fensterkonflikte und Empfehlungssuche verbessern
- [x] 239 Datentests, alle 155 Browserfälle im frischen GitHub-Gesamtlauf, Unterpfad/Offline und Veröffentlichung dokumentiert; öffentliche Dateien bytegleich geprüft
- [ ] Reale Gruppenerkennungsqualität und echtes iPhone/Safari im Alltag bewerten

## Version 0.17.1 – Repository bereinigen

- [x] Vor Änderungen vollständigen Projektstand und lesbare GitHub-Einstellungen sichern
- [x] Alle 158 Archivdateien, Git-Bundle und regulären Wiederherstellungsweg prüfen
- [x] Überschriebene Stile, ungenutzte Selektoren und frühere Sicherungs-Wrapper entfernen
- [x] Chat-Freigabe von erst bei Bedarf ausgeführtem Anfragecode trennen
- [x] Node-24-Actions pinnen und automatisierte Prüfungen ergänzen
- [x] Aktuelle Anleitung und alte Versionsbeschreibungen auseinanderziehen
- [x] Finale Browser-/Build-/GitHub-Prüfungen und Veröffentlichung dokumentieren

## Version 0.17.0 – vollständiger Rundgang

- [x] Quellinventar aller 27 TSX-Dateien, Unteransichten, Bedienung und Texte in APP_AUDIT.md dokumentieren
- [x] Bild-Lebensdauerfehler mit verzögertem currentSrc gegen alten Build reproduzieren und beheben
- [x] Foto-Wiederholung/Original-Fallback sowie Favoriten-/Wäsche-/Exportregressionen prüfen
- [x] Bereichszustände und Scrollposition, begrenzte Tagesgeste und stabile gespeicherte Looks
- [x] Erreichbare Schliessen-Zeile, Entwurfschutz, eindeutiger Filter-Reset und schliessende Farbprobe
- [x] Veraltete Texte, KI-Schalter/-Abbruch, Hinweis-Rückmeldungen und Tippflächen verbessern
- [x] 219 Datentests, kompletter Lauf mit 129 Browserfällen und 22 Chat-/Stilgespräch-Nachprüfungen; Darstellung, Projektpfad und Offline geprüft
- [x] Pages-Lauf 39371910692 erfolgreich; öffentliche Version, Bildkorrektur/Bedienhilfe, HTML/JS/CSS, Manifest, Icons und Service Worker bytegleich zum geprüften Build
- [ ] Echte iPhone-/Safari-Geräteprüfung

## Version 0.16.1 – Schwarz-Weiss-Icon

- [x] Eigenständiges verflochtenes M mit schwarzem Hintergrund erstellen und visuell prüfen
- [x] Original, reproduzierbare Exporte, sichere Android-Maskierung und bisheriges Motiv erhalten
- [x] HTML, Manifest und kompatible alte Icon-Adressen aktualisieren
- [x] Build, 218 Datentests, acht betroffene Browserabläufe sowie Projektpfad und Offline-Icons prüfen
- [x] Pages-Lauf 39368617355 erfolgreich; öffentliche Icons, Aliase, HTML/Manifest, JS/CSS und Service Worker bytegleich zum geprüften Build
- [ ] Installation und Icon-Aktualisierung auf echtem iPhone prüfen

## Version 0.16.0 – freiwilliges Stilgespräch

- [x] Acht zusätzliche Fragen im Chat mit bewusstem Speichern, Überspringen und Fortsetzen
- [x] Kleiner Punkt am Stylist-Einstieg für neue Fragen und ungelesene Antworten
- [x] Sichtbarkeit und gerätelokale Lesemarkierungen berücksichtigen
- [x] Bestätigte Antworten in lokale Stilgewichtung sowie bestehende Online-Kontexte aufnehmen
- [x] Sicherungsformat 6, alte Formate 1–5, Reset-/Merge- und Zwei-Fenster-Schutz
- [x] 218 Logik-/Datentests und gezielte Chat-/Stilgespräch-Browserabläufe bestanden
- [x] Vollständiger Browserlauf: alle 119 Fälle bestanden; Darstellung und Offline-Fortsetzen im Projektpfad geprüft
- [x] Version 0.16.0 veröffentlicht: Pages-Lauf 39320217059 erfolgreich; öffentliche Version, Gespräch/Punkt, JS-/CSS-Bytegleichheit, Manifest und Service Worker bestätigt

## Version 0.15.0 – neues Garderobenjournal

- [x] Vorherigen Designstand als GitHub-Tag und Quellarchiv sichern
- [x] Papier-/Tintenpalette, Serifentypografie und neue Wortmarke umsetzen
- [x] Ruhige Textnavigation, flache Reiter, neue Foto-Bühnen und Kategoriezeichnungen
- [x] Startseite, Kollektion, Outfits, Editor, Einstellungen und Chat gemeinsam gestalten
- [x] Freiwilligen Stilcheck hinter dem Tageslook anordnen
- [x] Mobile/Browser-/Offline-Abläufe, Kontraste und gezielte Design-Rückkehr geprüft; 198 Logik-/Datentests und alle 109 Chromium-Browserfälle bestanden
- [x] Version 0.15.0 veröffentlicht: Pages-Lauf 39297516637 erfolgreich; öffentliche Version, neue Papierpalette, Manifest/Service Worker und JS-/CSS-Bytegleichheit bestätigt

## Version 0.14.0 – im Gespräch mit MyStyle

- [x] Persönlichen kostenlosen Chat mit eigenem Einstieg und einmaliger gerätelokaler Freigabe
- [x] Begrenzten relevanten Bestand, Stilprofil, Bewertungen, Wetter und Gesprächskontext nutzen
- [x] Folgefragen, geprüfte Outfitkarten und ausdrückliches Speichern mit erneuter Prüfung
- [x] Verlauf, Löschen, Offline-Lesen, additive Datenmigration und Sicherungsformat 5 mit Altkompatibilität
- [x] Diktieren/Vorlesen nach Browser-Unterstützung, Fehler- und Abbruchverhalten mit schreibbarem Entwurf
- [x] Erste 198 Logiktests und zwölf gezielte Chat-Browserfälle bestehen
- [x] Gesamtlauf mit 108 Chromium-Fällen und 198 Logiktests, zwölf letzte Chat-Nachprüfungen und Projektpfad/Offline-Verlauf bestätigen
- [x] Version 0.14.0 veröffentlicht: Pages-Lauf 39288987728 erfolgreich; öffentliche Version, JS/CSS-Bytegleichheit, Installationspfad und Service Worker bestätigt
- [ ] Spracheingabe/Vorlesen und Tastaturverhalten auf echtem iPhone/Safari erproben

## Version 0.13.0 – persönliche Empfehlungen

- [x] Freiwilligen Stilcheck mit drei Schritten, dauerhaftem Überspringen und späterem Bearbeiten einbauen
- [x] Antworten im Generator und bei Tauschteilen wirksam gewichten; Abwechslung und Farbwünsche berücksichtigen
- [x] Einheitliche positive/negative Rückmeldung an Tages-, Rückblick-, vorgeschlagenen und gespeicherten Looks
- [x] Farben, Stil und Anlass als unterschiedliche Ablehnungsgründe behandeln; Alternativen ohne negatives Lernen erhalten
- [x] Begrenzte übertragbare Hinweise aus Bewertungen und Anlassbezug auch im Online-Stylisten berücksichtigen
- [x] Einzelnes Zurücknehmen, bestätigtes Zurücksetzen und Schutz vor konkurrierenden Änderungen
- [x] Profil und Bewertungsdetails vollständig sichern, alte Sicherungen lesen und Fehlwerte vor Import ablehnen
- [x] Gesamt-Browserlauf (96 Fälle), 177 Logiktests und funktionalen Projektpfad-Build bestätigen
- [x] Version 0.13.0 inzwischen öffentlich bestätigt: Pages-Lauf 39280451922, HTTPS-App-Skript mit 0.13.0 und Stilcheck am 19.10.2026 geprüft
- [ ] Echte iPhone-/Safari-Bedienung und Empfehlungsqualität im Alltag erproben

## Phase 1 – zuverlässiger privater Kleiderschrank

- [x] Projektstruktur, Produktanforderungen und Entwicklungsplan
- [x] React/TypeScript/Vite, Tailwind und lokales Datenmodell
- [x] Designsystem, Startseite, Bottom Navigation und Dunkelmodus
- [x] Fotos, Galerie, Suche, Filter und vollständige Bearbeitung
- [x] Export/Import inklusive Bildern mit Validierung und atomarem Schreiben
- [x] PWA, Offline-App-Shell und Updatehinweis
- [x] Automatisierte Tests, Produktionsbuild und iPhone-Bildschirmgrössen
- [x] Einfache Start-, iPhone- und Hostinganleitung
- [x] Reproduzierbarer Cloud-Installationsablauf mit eingefrorener Lockdatei und Tests

## Phase 2 – Outfits aus dem eigenen Bestand

- [x] Bestehende Version aus Sicht von Datenverlust, Fehlerfällen, Migration und Bedienung gegenprüfen; Befunde in REVIEW.md
- [x] Entwicklungsregeln in der nun freigegebenen AGENTS.md
- [x] Lokaler Generator mit echten Bestandsreferenzen, vollständigen Basis-Looks und erklärbaren Regeln
- [x] Anlass, Saison, Stil und optionale Accessoires; fehlende Angaben transparent behandeln
- [x] Neue Kombinationen, Speichern, Benennen, Löschen und Favorisieren von Outfits
- [x] Lieblingsfarben/-stile und positives/negatives Feedback lokal merken
- [x] Abhängige Outfits/Feedback bei Kleidungsstück-Löschung atomar entfernen
- [x] Additive Datenbankmigration und vollständige Sicherung Version 2; alte Sicherungen weiterhin lesen
- [x] Gegenprüfungen, Regressionstests und neue Browserabläufe

Phase 2 ist abgeschlossen. Keine automatische Bilderkennung oder vorgetäuschte KI-Bewertung in Version 0.2.

## Phase 3 – Alltag und Wetter

- [x] Additive Datenbankversion 3 mit Kalender und optionalem Wetterort
- [x] Lokale Kalendertage, Monatswechsel, geplante/getragene Looks und Notizen
- [x] Zukünftige Tragebestätigungen verhindern; veraltete Änderungen/Löschungen erkennen
- [x] Berechnete Tragehäufigkeit und leichte Gewichtung bereits getragener Stücke
- [x] Abhängige Kalendereinträge atomar bei Outfit-/Kleidungsstück-Löschung entfernen
- [x] Ortssuche und Standort ausschliesslich nach Nutzeraktion, gerundete Koordinaten
- [x] Wetterabruf, bewusste Aktivierung für Vorschläge, Quelle/Zeitpunkt/Zeitzone und Aktualitätsgrenze
- [x] Grobe Temperatur-/Saisonregeln, vorhandene Jacken und ehrlicher Regenhinweis
- [x] Offline-Wetter, kein automatischer Abruf und lokales Vergessen
- [x] Vollständige Sicherung Version 3; alte Sicherungen Version 1/2 lesen
- [x] Automatisierte Daten-/Browserprüfungen und iPhone-Bildschirmgrössen
- [x] Echte Ortssuche und Vorhersage per HTTPS nach Anwendung der Netzwerkfreigabe
- [ ] Zusätzlicher Live-Browser-/CORS-Nachweis und echter iPhone-Test

Die Softwarefunktionen sind in Version 0.3 implementiert. Nach der Domainfreigabe lieferten beide echten Open-Meteo-Endpunkte am 15. Oktober 2026 HTTP 200: Zürcher Ort und sieben Vorhersagetage in Europe/Zurich mit erwarteten Einheiten. Die automatisierten Wetterprüfungen verwenden weiterhin kontrollierte Antworten. Cloud-Chromium meldet beim zusätzlichen echten Browserabruf ERR_CERT_AUTHORITY_INVALID für das Cloud-Proxy-Zertifikat. Dessen Aufnahme in den Browser-Vertrauensspeicher wurde von der automatischen Freigabeprüfung abgelehnt und nicht durchgeführt. Browser-CORS und iPhone bleiben offen; keine TLS-Prüfung deaktiviert.

## Phase 4 – lokale Assistenz

- [x] Offizielle Dokumentation und Lizenzen lokaler Verfahren prüfen; Grenzen und Quellen in IMAGE_ASSISTANCE.md
- [x] Kleine lokale Farbprobe ohne Modell oder Upload, mit expliziter Übernahme und manueller Korrektur
- [x] Antippen, Tastatur/Positionsregler, Offline und unveränderte Fotodaten prüfen
- [x] Unabhängige Gegenprüfung: Outfit-Namenskonflikte verhindern und Ersetzungswarnung vervollständigen
- [x] Konkrete U2NETP-Modellgewichte einschließlich Lizenz, Prüfsumme und Offline-Auslieferung auswählen
- [ ] Freistellung/Erkennung auf echtem iPhone prüfen: Genauigkeit, Downloadgröße, Speicher und Laufzeit
- [x] Echte Freistellung als getrennte experimentelle Option mit Vorschau und erhaltenem Original integrieren
- [ ] Erst nach geeigneter Geräteprüfung Freistellung als stabile iPhone-Funktion einstufen; automatische Merkmale bleiben offen

Version 0.4 lieferte die Farbprobe. Version 0.5 ergänzt echte U2NETP-Inferenz im Browser, bewusst experimentell bis zur Geräteprüfung. Bildbewertung und Kleiderklassifikation bleiben ausstehend. Keine Bildübertragung ohne ausdrückliche Zustimmung. Der nächste Qualitätsnachweis für das Modell ist der dokumentierte echte iPhone-Test, keine behauptete Simulation.

## Bereitstellung und letzte externe Nachweise

- [x] Manuell startbarer GitHub-Pages-Workflow mit festen Action-Commits, Format-/Datenprüfung und Projektpfad-Build
- [x] Private Repositories im Workflow überspringen; keine Sichtbarkeits- oder Tarifänderung
- [x] Einfache Installations- und echte Gerätecheckliste in IPHONE_CHECK.md
- [x] GitHub Pages aktivieren, Workflow tatsächlich ausführen und öffentliche HTTPS-Seite prüfen
- [ ] Cloud-Browser-Vertrauen für echten Wetter-/CORS-Test ausdrücklich freigeben
- [ ] Echten iPhone-Test durchführen

Die früheren Netzwerk-/Administrationsblocker für die Veröffentlichung sind überwunden: Der Nutzer hat Repository-Sichtbarkeit und Pages eingestellt; Workflow-Start über den vorhandenen Zugang, Build und Deployment sowie öffentliche HTTPS-Prüfung waren erfolgreich. Cloud-Chromium meldet weiterhin ERR_CERT_AUTHORITY_INVALID für die Cloud-Proxy-CA. Deren Aufnahme wurde vom Auto-Review abgelehnt; keine Vertrauensänderung oder TLS-Umgehung ausgeführt. Dies verhindert den zusätzlichen Cloud-Browsernachweis, nicht die bestätigte öffentliche Auslieferung.

## Testprotokoll

Ausgeführt am 15. Oktober 2026 in der Linux-Cloud-Umgebung mit Node 24.19.0:

- `npm run build`: bestanden, inklusive TypeScript-Prüfung und erzeugtem Service Worker.
- `npm test`: 19 Tests bestanden. Suche/Filter, Sicherungsformat, eingebettete Bilder, ungültige Eingaben, Zusammenführen, Ersetzen und Transaktions-Rollback.
- `npm run test:e2e`: 7 Chromium-Browserprüfungen bestanden. Fotoaufnahme-Importpfad mit Datei, JPEG-Verarbeitung, Bearbeiten, IndexedDB-Persistenz nach Neuladen, Suche, Filter, Favoriten, Löschbestätigung, Export und Wiederherstellung inklusive Foto, fehlerhafte Sicherung, Offline-Neustart und Schutz ungespeicherter Eingaben.
- Layouts bei 375, 390 und 430 Pixeln: Screenshots erstellt, keine horizontalen Überläufe. Startseite, dunkle Einstellungen und Editor visuell geprüft. Hell-/Dunkelmodus bleibt nach Neuladen erhalten. Kein externer Netzwerkzugriff im Haupt-Funktionstest.
- `VITE_BASE_PATH=/Kleiderschrank/ npm run build`: bestanden. Separater Browser-Smoke-Test für diesen Unterpfad: App, Service Worker, alle Manifest-Icons und Offline-Neuladen bestanden, keine JavaScript-Fehler.
- `npm audit --omit=dev`: keine bekannten Sicherheitsmeldungen für Laufzeitabhängigkeiten zum Prüfzeitpunkt.
- Gesamter Installationsablauf mit `npm ci --no-fund --no-audit`, Build, 19 Datentests und 7 Browserprüfungen erneut erfolgreich ausgeführt. Entwicklungsserver gestartet; separate Browserprüfung für Darstellung, Navigation und Editor bestanden.

Ein anfänglicher Offline-Test zeigte, dass der neue Service Worker die bereits offene Seite noch nicht übernahm. `clientsClaim` wurde aktiviert; der vollständige Browserlauf besteht anschliessend einschliesslich Offline-Prüfung. Eine fehlerhafte Suchtest-Fixture wurde korrigiert (zwei Stücke hatten unbeabsichtigt dieselbe Marke).

Nicht ausgeführt: echter iPhone-/Safari-Test, reale Kamera/HEIC, Home-Bildschirm-Installation, Speicherdruck, reale Hosting-Veröffentlichung und WebKit-Testlauf. Der zusätzliche Playwright-Browserdownload wurde mit „Domain forbidden“ blockiert; der vorhandene System-Chromium wurde stattdessen erfolgreich genutzt. WebKit bleibt optional und ist kein behaupteter Safari-Nachweis.

### Erneute Prüfung und Version 0.2

Am selben Tag nach der Gegenprüfung und Implementierung von Phase 2 ausgeführt:

- Produktionsbuild inklusive TypeScript und PWA: bestanden.
- `npm test`: 37 Tests bestanden. Neu unter anderem Datenbankmigration, gleichzeitige Favoritenaktionen, veraltete Bearbeitungen, Bestandsgrenzen, Outfit-Vollständigkeit, Referenzen, Saison-/Anlassregeln, Vorlieben, Ablehnungen und vollständige Wiederherstellung aller neuen Datenarten mit Transaktions-Rollback.
- `npm run test:e2e`: kompletter Lauf mit 13 Chromium-Prüfungen bestanden. Alle ursprünglichen Abläufe sowie neue Outfit-, Feedback-, Vorlieben-, Sicherungs- und Löschabläufe. Eine beschädigte Bilddatei mit gültiger JPEG-Signatur wird vor dem Import abgewiesen.
- Neue Outfit-/Vorliebenansichten bei 375, 390 und 430 Pixeln auf Überlauf geprüft, auch dunkel. Screenshots von Outfit-Auswahl und gespeichertem Look visuell geprüft.
- Einheitliche Formatierung und Format-Prüfbefehl eingeführt. Keine Veränderung der Laufzeitabhängigkeiten oder zusätzliche externen Dienste.

Der vollständige neue Browserablauf scheiterte zunächst an einem unpassenden Testselektor für das Kategorie-Auswahlfeld. Nach Auswahl über die tatsächliche Combobox-Rolle wurden die Abläufe erfolgreich ausgeführt. Dies war ein Testproblem; die Anwendung wurde nicht zum Umgehen des Tests vereinfacht.

Die Grenzen für echte iPhone-/Safari-, Kamera-, Installations-, Hosting- und WebKit-Prüfungen gelten weiterhin. Details und behobene Befunde stehen in REVIEW.md.

### Version 0.3

- Produktionsbuild inklusive TypeScript und PWA bestanden.
- `npm test`: 56 Tests bestanden. Neu: Migration von Version 2, Schaltjahre/Monatsgrenzen, lokale Tage, Tragehäufigkeit, zukünftige Tragetage, konkurrierende Kalenderbearbeitung/-löschung, abhängige Löschung, Wettervalidierung, Ablauf, gerundete Koordinaten und vollständige Sicherung/Wiederherstellung.
- `npm run test:e2e`: vollständiger Lauf mit 22 Chromium-Prüfungen bestanden. Alle bisherigen Abläufe plus Kalenderplanung, Bestätigung, Offline-Wiederherstellung, Abhängigkeiten, bewusste Wetteranfragen, Standortablehnung/-freigabe, grobe Koordinaten, Serverfehler, Cache, Alterung, lokale Zeitzone und neue Layouts bei 375/390/430 Pixeln.
- Die Kalender-/Wetterdarstellung und dunkle Kalenderansicht wurden anhand der erzeugten Screenshots visuell geprüft.
- Ein Test-Matcher bewertete ein natives `option disabled` inkorrekt als aktiv. Die Prüfung verwendet jetzt die native `disabled`-Eigenschaft; zukünftige Tragebestätigungen werden zusätzlich im Datenmodell zurückgewiesen. Der vollständige Kalenderablauf besteht.
- Live-API und echtes iPhone bleiben unbestätigt. Standort und Wetter in Browserprüfungen sind Testdaten; kein realer Gerätestandort wurde angefragt.

### Version 0.4

- Produktionsbuild/TypeScript/PWA und Formatprüfung bestanden; keine neue Laufzeitabhängigkeit. Datenbank-/Sicherungsformat bleibt Version 3.
- `npm test`: 75 Tests bestanden. Neu: Farbzuordnung, Medianprobe, Positionen/Ränder/Transparenz, unveränderte Pixel sowie konkurrierende Outfit-Bearbeitung, gelöschte Looks und monotoner Versionszeitpunkt auch bei zurückgestellter Uhr.
- `npm run test:e2e`: kompletter Lauf mit 31 Chromium-Prüfungen bestanden. Neu: bewusste Farbübernahme, Verwerfen, Persistenz, identische exportierte Fotodaten, Tastatur, Offline ohne externe Anfragen, Fotowechsel/Entfernen, defektes Ersatzfoto und drei dunkle Bildschirmbreiten. Zwei-Tab-Konflikt und vollständiger Hinweis vor Ersetzen mit älterem Backup geprüft.
- Der erste neue Layoutlauf verwendete versehentlich „Start“ als Testselektor statt des vorhandenen Navigationslabels „Heute“. Selektor korrigiert; danach kompletter Lauf erfolgreich. Keine Anwendungseinschränkung zum Umgehen des Tests.
- Dunkle Farbprobe bei 390 Pixeln anhand Screenshot visuell geprüft. Synthetische Farbflächen belegen Funktion, keine Genauigkeit bei realer Kleidung.
- Echte Wetterendpunkte nun per HTTPS erfolgreich; Live-Browserprüfung durch Cloud-Chromiums Zertifikatsvertrauen blockiert. Kein GPS verwendet, keine Prüfung umgangen. Details oben und in REVIEW.md.
- Echte iPhone-/Safari-/WebKit-/HEIC-/Installations-/Speicherdruck- und Hostingprüfungen sowie Modellbenchmarks weiterhin nicht ausgeführt.

### Version 0.5

- Echtes U2NETP-Modell, Lizenzhinweise und ONNX Runtime Web lokal integriert. Vorschau/Übernahme, erhaltenes Original, Abbruch und separat löschbarer Offline-Cache. Keine Fotos übertragen, keine kostenpflichtige API. Experimentell bis zum echten iPhone-Test.
- Datenbank-/Sicherungsformat 4 mit Original und transparentem PNG; Formate 1–3 lesbar. Beide Bilder validiert und in Kapazitätsgrenzen einbezogen.
- `npm ci`, Produktionsbuild/TypeScript/PWA, 79 Datentests, 35 Chromium-Browserprüfungen und Formatprüfung bestanden. Tests umfassen echte Inferenz, Offline-Cache, Bilder-Wiederherstellung und Fehlerfälle. `npm audit --omit=dev` ohne bekannte Laufzeit-Schwachstellen zum Prüfzeitpunkt.
- Projektpfad `/Kleiderschrank/` separat einschließlich Icons, echter Inferenz und Offline-Neuladen/erneuter Inferenz geprüft. Passende Base-Konfiguration auch beim lokalen Preview nötig. KI-Vorschau auf synthetischem Testhemd visuell geprüft.
- Manuell auslösbarer GitHub-Pages-Workflow und Gerätecheckliste vorbereitet. Keine öffentliche Veröffentlichung behauptet. Echte iPhone-/Safari-/Kamera-/HEIC-/Speicherdruck-/Modelldatenqualitätsprüfungen bleiben offen.
- Entwicklungsstart nach `npm ci` separat mit echter KI geprüft. Nachträgliche Vite-Neuladung beim ersten Worker durch frühzeitige ONNX-Abhängigkeitsoptimierung behoben; ungespeicherter Testname bleibt erhalten.

### Öffentliche Veröffentlichung

Am 15. Oktober 2026 nach manueller Pages-Einrichtung durch den Nutzer veröffentlicht: https://treemonsal.github.io/Kleiderschrank/. GitHub-Lauf 38783006210 für Commit ca4af46a32520603fd42eb1a12a49a0cfdbbdf4f: Build und Deployment erfolgreich. Öffentliche HTML-/JS-/CSS-Dateien, Installationsmanifest/-icons, Service Worker, KI-Worker und beide KI-Binärdateien liefern HTTP 200. Modell und WASM stimmen mit den gepinnten SHA-256-Werten überein. Manifest-Scope/Startpfad passen; große KI-Binärdateien bleiben außerhalb des automatischen Precache. Echter iPhone-Test bleibt offen; Cloud-Browser-HTTPS blockiert durch bestehendes CA-Vertrauen.

## Version 0.6 – neuer Benutzerauftrag

- [x] Ausschliesslich dunkle Apple-inspirierte Gestaltung mit Systemschrift und schwebender Navigation.
- [x] Fotoimport für automatische Merkmale, Freistellungsvorschau, Abbruch und Erhalt eigener Eingaben.
- [x] Kostenlose CPU-Servervorlage: Qwen3-VL-2B + BiRefNet-General-Lite, authentifizierte Endpunkte, keine Fotodateien/-logs.
- [x] Getrennte Fehlerpfade, Schema-/Uploadprüfung und Verbindung mit ausdrücklicher Foto-Freigabe.
- [ ] Kostenlosen Hosting-Account verbinden und Server bereitstellen (HF_TOKEN fehlt).
- [ ] Echte Kleidungsfotos auf bereitgestelltem Server und Safari/iPhone prüfen; Cloud-Vertragstests ersetzen keine Qualitätsprüfung.

## Version 0.6.1 – kostenloser Betrieb tatsächlich geprüft

- [x] HF-Zugang sicher eingebunden und mit Write-Rolle bestätigt.
- [x] Hostingannahme durch echten API-Aufruf geprüft: HF-Docker benötigt PRO, deshalb kein eigener Server erstellt und keine Kosten ausgelöst.
- [x] Alternative über kostenlose öffentliche Community-APIs mit echten Fotoanfragen geprüft und integriert.
- [x] Kein Token/Server im normalen App-Import mehr nötig. Klare Einwilligung und Hinweise auf temporäre Drittanbieter-Dateien/Limits.
- [x] Echten Fotoimport inklusive aller Merkmale, transparenter Vorschau und Speichern erfolgreich durchlaufen.
- [ ] Native Safari-/iPhone-Prüfung durch Benutzer; Cloud-Browser mit TLS-geprüfter HTTP-Brücke ersetzt das nicht.

## Version 0.6.2 – Nutzerfeedback

- [x] Alten Sammelfehler untersucht: Erkennung betroffen, Freistellung laut Nutzer funktionsfähig; alter Fehlergrund nicht mehr eindeutig rekonstruierbar.
- [x] Anbieterfehler aus HTTP, Gradio-SSE und Qwens vollständiger `[ERROR]`-Antwort unterscheiden; eventuelle Wartezeit nur vom Anbieter übernehmen.
- [x] Apple-inspirierte neutrale Dunkelpalette, blaue Akzente, Glasnavigation mit beweglicher Auswahlfläche und zugänglichen Alternativen.
- [x] Regressionen für Limit, Ausfall, unbekannten Fehler, Netzwerk, Teilresultate und mobile Navigation ergänzen.

## Version 0.7 – Tageslook und weniger Bedienung

- [x] Statischen Startseitenblock durch automatischen Tageslook mit Kalender-Vorrang ersetzen.
- [x] Wetter mit Ort/Tagesspanne auf der Startseite; vorhandenen Ort bei Bedarf automatisch online aktualisieren.
- [x] Ortsauswahl direkt speichern, kurz bestätigen und schliessen; explizites Schliessen, Fehler und späte Antworten berücksichtigen.
- [x] Anlass, Saison, Stil, Accessoires und Wetterverwendung dauerhaft speichern, Vorliebenänderungen getrennt zusammenführen und mit Backup erhalten.
- [x] Aktivierte Foto-KI kompakt, Hinweise aufklappbar, Aktivieren-Knopf entfernen.
- [x] Wischgesten für Hauptnavigation einschliesslich Schutz von Eingaben, Dialogen und Scrollen.
- [x] Regel-/Bestands-/Sicherungstests und neue mobile Abläufe inklusive nativer Chromium-Touch-Ereignisse.
- [ ] Neue Abläufe auf echtem iPhone/Safari im Alltag prüfen; Cloud-Emulation ersetzt das nicht.

## Version 0.8 – Navigation durch Tage

- [x] Zusätzlichen Farbwunsch einbeziehen: Platin/Silber statt farbigem UI-Akzent, mit neuen Icons und klaren Kontrasten.

- [x] Wischen zwischen Haupttabs entfernen, auf der Startseite Tage zurück/vor wechseln.
- [x] Wochenleiste, Monatsauswahl mit automatischem Schliessen und Rückkehr zu heute.
- [x] Bestätigte Historie, unbestätigte Pläne, Zukunft und leere Tage korrekt unterscheiden.
- [x] „Heute getragen“ einschliesslich atomarem Outfit-/Kalenderspeichern und Schutz vor konkurrierenden Änderungen.
- [x] Farbringe aus bestätigten Looks in beiden Kalenderansichten, neue Farbstände sichern und alte Einträge kompatibel lesen.
- [x] Tages-/Status-/Farb-/Backup-Regressionen sowie native mobile Chromium-Gesten und Layouts bei 375/390/430 Pixeln prüfen.
- [ ] Neue Tagesnavigation und Farbringe auf echtem iPhone/Safari prüfen.

## Version 0.9 – weniger Handgriffe im Alltag

- [x] Einzelnes Kleidungsstück im heutigen Look tauschen und Auswahl dauerhaft merken
- [x] Heutige Kalenderpläne atomar anpassen, historische Tage und gemeinsame Looks erhalten
- [x] Kürzlich getragene Stücke und Kombinationen bei der Auswahl geringer gewichten
- [x] Wäsche-Status mit Filter, Editor und Ausschluss aus automatischen Vorschlägen
- [x] Tageskarte folgt dem Finger mit Rückkehr-/Weitergleiten und reduzierter Bewegung
- [x] Sicherungserinnerung nach einer Woche bei neuen Daten, Pause und Abschaltung
- [x] Neue Angaben im kompatiblen Sicherungsformat exportieren, validieren und importieren
- [x] Gesamtprüfung und Veröffentlichung der Version 0.9.0 abschliessen

Version 0.9.0: 129 Datentests, 63 Chromium-Browserfälle, Produktionsbuild und Formatprüfung bestanden. [Pages-Lauf 38857466291](https://github.com/treemonsal/Kleiderschrank/actions/runs/38857466291) veröffentlichte App-Commit `3fe5c12133bc3ad07e590a20df7ef82a1ef42b7f` erfolgreich; öffentliche Version und neue Funktionen über HTTPS geprüft.

- [ ] Bedienung auf echtem iPhone/Safari nach den neuen Prüfhinweisen erproben

## Version 0.10 – kritische Produktprüfung

- [x] Bedienung und Empfehlungen mit Codeprüfung, eigenem Testbestand und mobilen Ansichten prüfen
- [x] Redaktionelle Bewertung aller wichtigen Bereiche und Grenzen in AUDIT.md festhalten
- [x] Ersten Fotoimport und Tragebestätigung in den ersten Bildschirm verlegen
- [x] Direkte gespeicherte Tagesalternative, ohne übersprungene Looks abzulehnen
- [x] Jacke und Accessoire gemeinsam bewerten, Stilkohärenz und positive Stückpaare berücksichtigen
- [x] Positive Bewertungen zurücknehmbar machen und auf Home anbieten
- [x] Speicherfehler lesbar machen, Tastatur-Sprunglink, klare Sprache und Wetterdarstellung
- [x] Abschliessende Gesamtprüfung und Veröffentlichung 0.10.0 dokumentieren
- [ ] Echte iPhone-/Safari-/VoiceOver-Erprobung und längerfristige persönliche Empfehlungsqualität beurteilen

Version 0.10.0: 140 Datentests, 70 Chromium-Browserfälle, Produktionsbuild und Formatprüfung bestanden. [Pages-Lauf 38859835037](https://github.com/treemonsal/Kleiderschrank/actions/runs/38859835037) erfolgreich; öffentliche Version und neue Funktionen über HTTPS geprüft.

## Version 0.11 – Bewegung und direkte Rückmeldung

- [x] Wiederholbare Wäschetrommel, Herz-Puls, Bewertungs-/Tausch-Feedback
- [x] Federnde Glasnavigation und optionale native Seitenüberblendungen
- [x] Weichere Fenster-, Foto-, Outfit- und Toast-Einblendungen
- [x] Letzte Auswahl bei schnellen Tabwechseln, funktionaler Fallback ohne Animations-APIs
- [x] Laufende Effekte bei reduzierter Bewegung stoppen und neue Bewegungen unterdrücken
- [x] Vollständige Regression, visuelle Gegenprüfung und Veröffentlichung 0.11.0 dokumentieren
- [ ] Bewegungsgefühl und Leistung auf echtem iPhone/Safari erproben

Version 0.11.0: 140 Datentests, 75 Chromium-Browserfälle, Produktionsbuild und Formatprüfung bestanden. [Pages-Lauf 38862535685](https://github.com/treemonsal/Kleiderschrank/actions/runs/38862535685) erfolgreich; öffentliche Auslieferung von Version und neuen Animationen über HTTPS geprüft.

## Version 0.11.1 – Homescreen-Icon

- [x] Neues Platin-Motiv, Original und reproduzierbare Exporte in allen Installationsgrössen
- [x] Neue Icon-Adressen, kompatible alte Adressen und unveränderter Installationspfad
- [x] Export-, Offline- und vollständige Regressionsprüfung abschliessen
- [x] Version 0.11.1 veröffentlichen und öffentliche Icon-Dateien prüfen
- [ ] Neues und bereits installiertes Homescreen-Icon auf echtem iPhone prüfen

Version 0.11.1: 140 Datentests, 75 Chromium-Browserfälle, Produktionsbuild und Formatprüfung bestanden. [Pages-Lauf 38863456501](https://github.com/treemonsal/Kleiderschrank/actions/runs/38863456501) veröffentlichte App-Commit `df87983299bd2e1f6b45d9c2be400de6b42d0c4d` erfolgreich. Alle neuen Icon-Dateien über HTTPS mit identischen SHA-256-Prüfsummen und korrekten Grössen geprüft; neue Icons zusätzlich lokal offline verfügbar.

## Version 0.11.2 – Seitenwechsel ohne verspätete Menüleiste

- [x] Verdeckung der festen Navigation durch native Seiten-Snapshots reproduzieren
- [x] Seiteninhalt direkt animieren und Menüleiste durchgehend sichtbar halten
- [x] Visuellen Regressionstest gegen die fehlerhafte alte Version bestätigen
- [x] Vollständigen Browser-/Daten-/Build-/Formatlauf abschliessen
- [x] Version 0.11.2 veröffentlichen und öffentliche Auslieferung prüfen
- [ ] Wechselgefühl und feste Glasleiste auf echtem iPhone/Safari prüfen

Version 0.11.2: 140 Datentests, 76 Chromium-Browserfälle, Produktionsbuild und Formatprüfung bestanden. [Pages-Lauf 38864384462](https://github.com/treemonsal/Kleiderschrank/actions/runs/38864384462) für App-Commit `e02bd5694ae020ba7b3a26b9d66a03a0120b1185` erfolgreich. Öffentliche App-Version und korrigierte Animations-CSS über HTTPS geprüft; bestehende Funktionen, Installationspfad und neue Platin-Icons erhalten.

## Version 0.12 – Online-Stylist

- [x] Kostenlos verfügbares Qwen3-VL-8B und echten Foto-/Antwortvertrag prüfen
- [x] Begrenzte Outfit-Vergleiche mit Bildern, Kontext und konkretem Wunsch integrieren
- [x] Vorhandene IDs, lokale Auswahl, Abbruch und konkurrierende Änderungen schützen
- [x] Begründung, optionale Tipps und Übernahme/Speicherung in Home und Outfits
- [x] Abschliessende Daten-/Browser-/Layoutprüfung: 160 Daten- und 88 Chromium-Browserfälle
- [x] Version 0.12.0 veröffentlichen und öffentliche Dateien prüfen
- [ ] Online-Stylist mit eigenen Kleidungsfotos auf echtem iPhone/Safari beurteilen

Version 0.12.0: 160 Daten-/Logiktests, alle 88 Chromium-Browserfälle, Produktionsbuild und Formatprüfung bestanden. Zwei echte Qwen3-VL-8B-Anfragen mit öffentlichen Testfotos erfolgreich. [Pages-Lauf 38883487126](https://github.com/treemonsal/Kleiderschrank/actions/runs/38883487126) für App-Commit `fa256770d3dc3a5b9064de94880959c32f9dd037` veröffentlicht; neue Oberfläche, 8B-Modul, Prompt, CSS und bestehende Installations-/Icon-Dateien über HTTPS geprüft.

## Version 0.12.1 – Foto beim Wäschewechsel

- [x] Zu frühes Freigeben noch angezeigter Bildadressen reproduzieren und korrigieren
- [x] Wiederholte Wäsche-/Sauberwechsel mit echten decodierten Fotos und identischem Export prüfen
- [x] Anzeige im Kleiderschrank, Neustart und Aufräumen aller Bildadressen prüfen
- [x] Vollständige Regression: Build, Format, 160 Daten- und 90 Chromium-Browserfälle
- [x] Version 0.12.1 veröffentlichen und öffentliche Dateien prüfen
- [ ] Wäschewechsel auf echtem iPhone/Safari kontrollieren

Version 0.12.1: 160 Datentests, alle 90 Chromium-Browserfälle, Produktionsbuild und Formatprüfung bestanden. [Pages-Lauf 38885598950](https://github.com/treemonsal/Kleiderschrank/actions/runs/38885598950) für App-Commit `4bca1baa30c813a31a2730e4b306ff68dadcaa59` erfolgreich; öffentliche Version und neue Bildadressen-Verwaltung über HTTPS bestätigt. Original und Freistellung im geprüften Wäscheablauf bytegleich erhalten, bestehende Online-KI-/Installationsdateien weiter erreichbar.
