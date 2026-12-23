# MyStyle: Designregeln

Feste Regeln von Tim. Vor jeder sichtbaren Änderung lesen. Wer davon abweichen will, fragt zuerst.

Prüffrage: Name zudecken. Erkennt man MyStyle trotzdem sofort?

## Was nur diese App hat

Nur die Kleider haben Farbe.

Immer:

- Kleider gross, Oberfläche unsichtbar
- Salbei zeigt heute und Favoriten
- Der Outfit-Name ist der grösste Text

Nie:

- Eine zweite Akzentfarbe
- Muster oder Farbe hinter den Kleidern

## Farben

| Farbe     | Wofür                      |
| --------- | -------------------------- |
| `#000000` | Hintergrund                |
| `#1c1c1e` | Flächen                    |
| `#f5f5f7` | Text und Hauptknopf        |
| `#9fc4a3` | heute, Favoriten und Knopf |

## Kommt in keiner App vor

- Kein Creme, kein Papier, kein Ziegelrot. Neutrales Grau, die Farbe bringt der Inhalt.
- Keine Serifen im Titel. Eine klare, fette Schrift.
- Kein kleines Etikett über dem Titel. Der Titel sagt es selber.
- Kein Farbstrich am Rand einer Box. Die ganze Fläche oder gar nichts.
- Kein Glitzerstern für Claude. Der Knopf sagt, was passiert.
- Keine 3D-Kante, kein Stempel, kein Wachssiegel. Flach.
- Keine drei gleichen Kärtchen mit Symbol. Eine Liste, die man lesen kann.
- Kein Verlauf, kein Leuchten, kein Glas als Schmuck. Eine Farbe, ganz.

## Gilt in jeder App

- Pro Ansicht ein voll gefüllter Hauptknopf.
- Eine Akzentfarbe. Farben mit fester Bedeutung zählen als Inhalt.
- Eine Schriftfamilie. Der Titel ist gross, fett und linksbündig.
- Grautöne sind neutral: Rot, Grün und Blau liegen höchstens 6 von 255 auseinander.
- Tippflächen mindestens 44 px. Abstände 4, 8, 12, 16, 24, 32.
- Bewegung höchstens 300 ms und nur als Antwort auf den Finger. Ausgenommen sind Figuren und Bewegung, die etwas zeigt. Bei reduzierter Bewegung steht alles still.

## Ausnahmen heute

- Ein Datum, eine Kategorie oder eine Anzahl darf klein über dem Titel stehen. Das sind Daten, kein Etikett.
- Im Code gibt es keine Ausnahme. Eine neue stünde mit Grund in `scripts/design-rules.json`, aber nur, wenn Tim zugestimmt hat.

## Prüfen

`npm run design` findet verbotene Farben, Schriften, Kanten, Verläufe, Sterne und Emojis. Es läuft mit den Tests in der CI, und bei Rot wird nicht gemergt. Aufbau, Titel und Hauptknopf prüft man am Bild, auf dem Handy und breit.
