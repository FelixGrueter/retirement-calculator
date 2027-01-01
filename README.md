# Retirement Calculator

Deutschsprachiger, flexibler Familienrenten- und Vermögensrechner – monatsgenaue Planung für mehrere Parteien mit gemeinsamen Kapital, regelmäßigen und einmaligen Ein- und Auszahlungen.

**Website:** https://felixgrueter.github.io/retirement-calculator/

## Funktionen
- Mehrstufige Eingabe ohne vorausgefüllte Standardwerte, Geburts- und Rentenmonat
- Weitere Parteien und flexible Zahlungsphasen
- Live-Schnellzugriff, Kapitalverlauf mit Jahres-Tooltip und Jahresübersicht
- CSV-Export, lokale Speicherung im Browser
- Geldbeträge in der Anzeige auf volle 100 Euro abgerundet

## Start und Test
Die Anwendung besteht aus statischen Dateien im Repository-Hauptverzeichnis. Öffne `index.html` lokal oder starte einen statischen Server, z. B. `python3 -m http.server 8000`. Für den Rechen-Smoketest: `node --test tests/smoke.test.cjs` (Node.js 18+).

GitHub Pages kann direkt den Hauptbranch aus dem Wurzelverzeichnis veröffentlichen.

## Projektplanung
[Roadmap und Open-Source-Recherche](docs/ROADMAP-AND-RESEARCH.md) · [GitHub Issues](https://github.com/FelixGrueter/retirement-calculator/issues)

Die Migration basiert auf dem lokal verfügbaren Archiv der Sites-Version 7. Die alte Demo-Datensatz-Erkennung wurde aus Datenschutzgründen entfernt. Die bisherige Website bleibt unberührt. Browser-Speicher auf einer anderen Domain wird nicht automatisch übertragen.

## Hinweise
Die Modellrechnung ist nominal und vor Steuern; sie ist keine Finanzberatung. Aktuell beginnt die Monatsrechnung im Januar 2027. Die Anwendung verarbeitet Eingaben im Browser, nicht in einem Anwendungsbackend. Die Website und das Repository sind öffentlich; keine persönlichen Finanzdaten im Quellcode, in Issues oder öffentlichen Beispielen speichern.

Die Lizenz für eine spätere Open-Source-Veröffentlichung wird nach der technischen Evaluierung ausgewählt. Bis eine Lizenz ausgewiesen wird, ist keine allgemeine Nutzungserlaubnis für den Quellcode erteilt.

## Altersvorsorgedepot 2027
Optional je Partei im letzten Formularschritt und Schnellzugriff. Details, Rechtsstand, Annahmen und Grenzen: [AVD-Modul](docs/AVD-2027.md). Automatisierte Tests: `node --test tests/*.test.cjs`.

[Produktvision und Roadmap](docs/PRODUCT-VISION-AND-ROADMAP.md) · [Dauerhafte Entwicklungsregeln](AGENTS.md)
