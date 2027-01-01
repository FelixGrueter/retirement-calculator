# Retirement Calculator – Roadmap und Open-Source-Recherche
Stand: 01.01.2027

## Entscheidung und Status
Die bisherige Version 7 wird ohne Funktionsausbau zu GitHub Pages migriert. Die bestehende Sites-Instanz bleibt unverändert. Erweiterungen erst nach Evaluierung der Alternativen.
Die Erweiterungen sind vorgemerkt, nicht automatisch terminiert. Ziel: möglichst wenig Eigenentwicklung, nachvollziehbare monatliche Berechnung für deutsche Haushalte, FLOSS, Datenschutz und Wartbarkeit.

## Aktuelle Architekturentscheidung und Priorität (01.01.2027)
- **Bestehende Anwendung und Datenbasis bleiben erhalten.** Kein Wechsel auf ein Drittwerkzeug. Andere Rechenkerne als Referenz und isolierte, lizenzgeprüfte Komponenten.
- [Technische Evaluierung 2027](TECHNICAL-EVALUATION-2027.md) dokumentiert den Code-Audit, den Gesetzesabgleich und die bestandenen Referenztests beider Berechnungswege.
- **Erste Funktionspriorität: AVD 2027 (#5)** mit direkter/mittelbarer Zulage, Kinderzulage, Starterbonus, Günstigerprüfung und korrekten Vertrags-/Auszahlungsregeln. Dafür nur die notwendige Erweiterung des bestehenden Datenmodells vorziehen, keine umfangreiche Neuentwicklung. Exakte AVD-Eingaben und Zuschusswerte sind notwendige Voraussetzung; Rundungsdarstellung abstimmen.
- Zielorientierter Einstieg (#10) nutzt dieselbe Monatsengine und die AVD-Zahlungsströme. Anschließend übrige Ausbauschritte.

## P0 – Open-Source-Evaluierung (erste Code-Analyse dokumentiert)
### Kandidaten
- RetireGolden (AGPL-3.0-only): https://github.com/RetireGolden/RetireGolden – browserbasierte Haushaltsplanung, Szenarien und Monte Carlo. Separaten TypeScript-Rechenkern auf Wiederverwendbarkeit prüfen. Jahresmodell und US-Steuerlogik sind Hürden.
- okama-planner (MIT): https://github.com/mbk-dev/okama-planner – monatliche Haushaltszahlungsströme, Ziele, Monte Carlo, Python. Prüfen, ob ein Backend auf einem eigenen VPS sinnvoller ist als eine statische Browser-App.
- driftcurve (Apache-2.0): https://github.com/imjoebond/driftcurve – mehrere Personen und unterschiedliche Rentenbeginne, Simulation und Entnahmestrategien. Junges Projekt mit US-Fokus; Monatsgenauigkeit prüfen.
- Wealthfolio (AGPL-3.0): https://github.com/wealthfolio/wealthfolio – umfangreiche Vermögensverwaltung, Self-Hosting auch ARM64, Ruhestandsplanung. Dokumentierte Einschränkung: Einzelpersonenmodell, pauschale effektive Steuersätze. Als Dashboard- und Architekturvorbild, nicht als unmittelbarer Ersatz.
  Dokumentation: https://wealthfolio.ai/docs/guide/retirement-planning/
- Ledgr (MIT): https://github.com/smdion/PersonalFinanceImproved – umfassende Haushaltsfinanzen, Vergleichsszenarien; US-Steuerlogik und größere Anwendung. Sekundärer Kandidat.
- Finanzfluss (AGPL-3.0): https://github.com/finanzfluss/calculators – spezialisierte Rechenmodule, insbesondere avDepot, avDepotSimulator, riesterOrAvDepot. Kein bestätigter vollständiger Familienplaner; Integrationskandidat.
- FiSim: https://www.fisim.de/ – deutsche Altersvorsorge-/Steuersimulation als fachlicher Vergleich. Keine verifizierte Open-Source-Lizenz/Codebasis; nicht übernehmen.

### Abnahmetest für alle ernsthaften Kandidaten
Ein gemeinsamer synthetischer Testhaushalt mit drei Personen, unterschiedlichen Geburts- und Rentenmonaten, gemeinsamem Kapital und individuellen Depots. Enthält laufende Ein-/Auszahlungen, einmalige Ein-/Auszahlungen, zeitliche Unterbrechungen, Steuern, Renten und ggf. AVD. Erst bei 0 % Rendite die monatlichen Salden exakt gegen eine unabhängige Referenzrechnung prüfen, danach Zinseszins, Inflation und Entnahmephasen. Keine Doppelzählung bei Transfers oder Rentenauszahlungen. Unveränderte flankierende Anforderungen: leere Startfelder, Monats-/Jahrespicker, Partei löschbar, Live-Parameter, Jahresübersicht und verständliche Grafik.
Weitere Kriterien: Lizenz und Abhängigkeiten, Tests und Wartung, eigenständiger Build, Offline-/Self-Hosting-Fähigkeit (ARM64 falls Backend), Export/Import, deutsche Steuer- und Förderlogik, monatliche Auflösung, nachvollziehbare Rechenmethodik.
Keine personenbezogenen Daten in fremde Demo-Apps eingeben.

### Entscheidungstor
A: Übernahme eines bestehenden Projekts, wenn Kernanforderungen erfüllt sind.
B: Rechenkern eines Projekts übernehmen und eigene Oberfläche beibehalten.
C: Bestehende eigene Anwendung modularisieren und ausschließlich geeignete Spezialbibliotheken integrieren.
Vor einer Entscheidung tatsächlichen Code, Lizenz, Testfälle und Laufzeitverhalten prüfen. Recherche allein reicht nicht. Keine Lizenzfreiheit allein aus einem öffentlichen Repository ableiten. Bei AGPL die Pflichten für abgeleitete/vernetzt bereitgestellte Software vor Umsetzung prüfen.

## P1 – Kernarchitektur und Datenmodell (wartet auf P0)
- Rechenkern von Oberfläche trennen, deterministische und reproduzierbare Monatsrechnung.
- Mehrere Personen, individuelle und gemeinsame Vermögenstöpfe, flexible Cashflows, Transfers, Szenarien.
- Berechnungen intern genau; Darstellung wie gewünscht auf volle 100 EUR abrunden. Keine Rundungsfehler in Folgemonaten.
- Versioniertes JSON-Datenmodell, Import/Export, automatisiertes Testset.

## P2 – Bedienbarkeit (wartet auf P0)
- Einfache und erweiterte Ansicht; schrittweiser Einstieg ohne vorgefüllte Standardwerte.
- Dashboard mit Kapital zur Rente, mittlerer Versorgungslücke und Reichweite; Parameter und Annahmen verständlich kennzeichnen.
- Live-Sidebar, verständliche Diagramme mit Jahres-Tooltip, Ereignismarkierungen, nominal/real umschaltbar, getrennte Jahresübersicht.
- Szenarien speichern, duplizieren und vergleichen, lokaler Datenschutz, Fehlermeldungen, Rückgängig-Funktion bei Löschungen, mobile Bedienung.

## AVD und deutsche Finanzlogik – erste Funktionspriorität (minimale P1-Erweiterung erforderlich)
- Finanzfluss-Rechenmodule evaluieren, an das gemeinsame Datenmodell anbinden.
- AVD als eigener Vermögenstopf je Person, Beiträge, Förderung, Kosten, Rendite, Auszahlungsphase getrennt abbilden.
- Deutsche Steuer- und Förderregeln mit Rechtsstand, Quellen, Annahmen und Referenztests versionieren. Keine pauschale Übernahme US-spezifischer Modelle.
- AVD- und normale Depotströme konsolidieren; keine Doppelzählung.

## P4 – Fortgeschrittene Planung
- Inflation, reale Kaufkraft, Nettorente, gewünschter Lebensstandard, Versorgungslücke und Rückwärtsrechnung.
- Sensitivitätsanalyse, Szenariovergleich und Monte-Carlo-Simulation mit nachvollziehbaren Annahmen.
- Abschließende Regressionstests und erst dann produktives Deployment.


## Zielbasierter Einstieg – Wunschrente (P2/P4, [Issue #10](https://github.com/FelixGrueter/retirement-calculator/issues/10))
- Alternativer, gleichwertiger Einstieg zur bestehenden Vermögensplanung: vom gewünschten monatlichen Brutto-Rentenziel im Alter ausgehen.
- Erste Frage als Fullscreen-Onboarding mit klickbaren Kacheln in 500-EUR-Schritten (z. B. 1.500 €, 2.000 €, 2.500 €, 3.000 €), ohne Vorauswahl; optional eigener Betrag. Danach schrittweise im etablierten Design die Person(en), Geburts-/Rentenmonate, Auszahlungshorizont, bestehende Bruttorenten und Einnahmen, Kapital, Sparbeiträge, Rendite, Kaufkraft und Restkapital abfragen.
- Rückwärts rechnen: aus der gewünschten Brutto-Gesamtversorgung und vorhandenen Brutto-Renten die private Versorgungslücke bestimmen; alternativ Ziel als zusätzliche private Entnahme angeben. Monatlich erforderliches Kapital zum Rentenbeginn, Sparrate, Vergleich mit geplantem Sparen und mögliche Unterdeckung berechnen. Ergebnisse mit Grafik, Live-Parametern und Jahresübersicht zusammenführen. Annahmen transparent anzeigen und intern genau rechnen.
- Bei mehreren Parteien individuelle Ziele und Rententermine unterstützen; keine Doppelzählung der Einkommen oder Vermögen. Brutto/Netto sowie heutige Kaufkraft versus Nominalwerte unterscheiden. Test der Rückwärtsrechnung mit 0 % Rendite und unabhängiger Vorwärtsrechnung; keine implizite Garantie.
- Reihenfolge: als Anforderung bereits bei der P0-Evaluierung berücksichtigen, Umsetzung nach Architekturentscheidung und Datenmodell. Bestehende Anwendung vorerst unverändert.

## Forschungsstand
Erste Quellcode-Analysen und neun lokale Referenztests sind dokumentiert. Fremdengine-Laufzeittests und vollständiger Steuer-/Rechtsaudit stehen noch aus. Kein verifizierter vollständiger FLOSS-Ersatz für alle deutschen monatsgenauen Mehrpersonenanforderungen gefunden.

## Migrationsstand und technische Anforderungen
- Statische HTML-, CSS- und JavaScript-Anwendung, clientseitige Berechnung und lokaler Speicher; keine Server-Datenbank. GitHub Pages dient der aktuellen Version als Hosting.
- Die alte Demo-Datensatz-Erkennung wurde aus dem öffentlich bereitgestellten Quellcode entfernt, um Namen und Beträge nicht zu veröffentlichen. Die leeren initialen Eingaben bleiben unverändert. Browser-Speicher ist origin-gebunden; Daten aus der bisherigen Website werden nicht automatisch übernommen.
- Die bisherige Rechenlogik startet im Januar 2027, Basisstand Dezember 2026; dynamisches Basisdatum und Import vorhandener Planungen sind geplante Weiterentwicklungen.
- Open-Source-Recherche ist eine Vorprüfung anhand öffentlicher Projektdokumentation, nicht ein abgeschlossener Code-Audit. Die endgültige Lizenzentscheidung ist offen. Keine externen Rechenbibliotheken wurden übernommen.
- Priorisierung aktualisiert: AVD mit minimaler Datenmodellerweiterung zuerst; Zielsolver/Onboarding im Anschluss; weitere Bedienbarkeit und Simulation später. Die Issues sind die operative Aufgabenliste.

### AVD-Implementierung 01.01.2027
Produktionsmodul mit Monatsledger, Förderungen, tariflicher Günstigerprüfung und Bruttoauszahlungen in der bestehenden App integriert. [Rechtsbasis, Testprotokoll und Grenzen](AVD-2027.md). Folgearbeiten: jährliche Status-/Einkommensänderungen, steuerpflichtige Auszahlungsanteile, mehrere Verträge/Überträge, Sonderfälle, unabhängiges fachliches Review und der gemeinsame Zielsolver (#10).

### Mitdenkende Eingaben – dauerhafte UX-Anforderung (01.01.2027)
[Projektregeln](../AGENTS.md) gelten auch für künftige Bausteine und den geplanten Ziel-Rentenmodus. Vorhandene Alters-/Datumsangaben werden automatisch zur Berechnung freiwilliger Schnellauswahlen verwendet; keine ungefragte Vorbelegung oder Änderung manuell bestätigter Daten. Explizit über Schnellauswahl verknüpfte Daten folgen dynamisch den jeweiligen Bezugsdaten.
- Regelaltersgrenze nach Geburtsjahr (§§ [35](https://www.gesetze-im-internet.de/sgb_6/__35.html), [235](https://www.gesetze-im-internet.de/sgb_6/__235.html) SGB VI), gesonderter voraussichtlicher regulärer Rentenbeginn im Folgemonat (§ [99](https://www.gesetze-im-internet.de/sgb_6/__99.html); bei Geburt am Monatsersten ggf. derselbe Monat). Keine Prüfung individueller Wartezeiten, vorzeitiger Rentenansprüche oder späterer Gesetzesänderungen.
- Spar- und Entnahmephasen: aktueller Monat, 18. Geburtstag, letzter Monat vor dem Rentenbeginn, Auszahlungsende 85/90/95, zwölf Monate/fünf Jahre ab gewähltem Start sowie gewählter Berechnungshorizont. Vorschläge sind je Partei und abhängig von der Eingabeart; Zeiten innerhalb inklusiver Monatsintervalle. Freier Monatspicker bleibt erhalten.
- AVD: Start ab 18 als Planungshilfe, nicht als Förderberechtigungsprüfung, bzw. aktueller Monat bei Erwachsenen; Hinweis zum letzten Sparmonat; Endalter 85/90/95 mit errechnetem Monat. Alle Empfehlungen im Onboarding und Schnellzugriff.
- Tests: `tests/date-suggestions.test.cjs` (8 neue automatisierte Tests, 31 insgesamt bestanden).


### Dynamische Datumsverknüpfungen
Schnellauswahlen speichern ab dieser Version neben dem berechneten Datum die Bezugsregel (Rentenbeginn, Monat davor, Geburtstag, Dauer ab Start oder Berechnungshorizont). Änderungen der Bezugsdaten aktualisieren die betroffenen Termine einschließlich Einmalzahlungen und AVD-Start. „Lösen“ oder eine manuelle Kalenderwahl fixiert das aktuelle/ausgewählte Datum. „Ab diesem Monat“ bleibt eine bewusst feste Auswahl, damit beim späteren Öffnen kein Sparbeginn wandert. Bereits vorhandene Daten ohne Herkunftskennzeichnung bleiben fest; zum Verknüpfen die gewünschte Schnellauswahl erneut anklicken. Ein konkret manuell vorgegebener Rentenmonat hat Vorrang. Unzulässige Zeiträume werden nicht still korrigiert, sondern angezeigt und von der Berechnung ausgeschlossen. 39 automatisierte Tests bestanden (8 neue).
 
Die aktuelle, priorisierte [Produktvision und Roadmap](PRODUCT-VISION-AND-ROADMAP.md) bündelt die operativen nächsten Schritte. Dieses Dokument bleibt die vertiefte Forschungs- und Architekturhistorie.
