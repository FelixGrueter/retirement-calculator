# Retirement Calculator – Produktvision und Roadmap

Stand: 01.01.2027. Prioritäten sind vorgeschlagen und mit dem Nutzer fortlaufend anzupassen; keine festen Liefertermine.

## Produktvision
Ein kostenloser, transparenter und datenschutzfreundlicher Altersvorsorge- und Vermögensplaner für deutsche Privathaushalte und Familien. Er soll komplexe Finanzplanung so zugänglich machen, dass Menschen ohne Expertenwissen verstehen, welche Bruttoversorgung möglich ist, welche Lücke zur Wunschrente besteht und wie sich Entscheidungen auf ihr Vermögen auswirken.

## Produktprinzipien
1. Zwei gleichwertige Einstiege: vorhandenes Vermögen und Spar-/Entnahmepläne vorwärts berechnen oder von der gewünschten monatlichen Bruttorente rückwärts planen.
2. Gemeinsame Familienplanung mit separaten Personen, Zeitpunkten, Vermögenstöpfen und Ansprüchen; keine Doppelzählung.
3. Das System denkt mit: bekannte Informationen wiederverwenden, Vorschläge dynamisch verknüpfen, manuelle Eingaben respektieren; keine ungefragten Standardwerte.
4. Transparente Ergebnisse: nominal/reale Kaufkraft, später Brutto/Netto, verständliche Grafiken, Jahreswerte, Quellen und Annahmen.
5. Fachlich belastbare, reproduzierbare Monatsrechnung mit Centgenauigkeit dort, wo sie relevant ist. Deutsches Recht versionieren, Referenzfälle testen und Grenzen offenlegen.
6. Bestehende eigene Datenbasis und Rechenkern erhalten; geeignete Open-Source-Lösungen als überprüfte Referenz und Komponenten, kein unkritischer Fremdengine-Wechsel.
7. Lokale Datenverarbeitung und Nutzerkontrolle; portable Sicherung, nachvollziehbare Änderungen und ein konsistentes, responsives Design.

## Roadmap nach Umsetzungsreihenfolge

| Phase | Inhalt | Stand / GitHub |
|---|---|---|
| 0 – Basis | GitHub Pages; mehrstufiges Onboarding, Parteien, freie Spar- und Entnahmephasen, interaktive Kapitalgrafik, Jahresübersicht/CSV, Live-Sidebar, leere Eingaben sowie dynamische Datumsvorschläge und Verknüpfungen | Kern umgesetzt; [#9](https://github.com/FelixGrueter/retirement-calculator/issues/9) |
| 1 – AVD 2027 | Separater Cent-Rechenkern mit direkter/mittelbarer Förderung, Kinderzulage, Einsteigerbonus, Günstigerprüfung, Kosten und Bruttoauszahlplan | Kern umgesetzt; Sonderfälle und unabhängige fachliche Prüfung offen, [#5](https://github.com/FelixGrueter/retirement-calculator/issues/5) |
| 2 – Wunschrente | Einstiegswahl, Bruttorentenziel in 500-€-Kacheln ohne Vorauswahl, eigener Betrag; bestehende Renten, private Lücke, erforderliches Kapital und Sparrate; gemeinsamer AVD-/Monatsrechenkern und nachvollziehbare Rückwärtsrechnung | Als nächster Funktionsschritt vorgeschlagen, [#10](https://github.com/FelixGrueter/retirement-calculator/issues/10) |
| 3 – Rechenmodell & Datenkontrolle | Individuelle/gemeinsame Konten, Transfers, dynamisches Basisdatum, versioniertes Datenmodell, Import/Export und Szenarien duplizieren/vergleichen | Offen, [#1](https://github.com/FelixGrueter/retirement-calculator/issues/1), [#7](https://github.com/FelixGrueter/retirement-calculator/issues/7) |
| 4 – Deutsche Finanzlogik | Rentenarten, Steuern, Netto-Auszahlungen, Soli/Kirchensteuer; AVD: variable Jahresberechtigung und zvE, mehrere Verträge, Überträge und Sonderfälle | Offen / fachlich verifizieren, [#4](https://github.com/FelixGrueter/retirement-calculator/issues/4), [#5](https://github.com/FelixGrueter/retirement-calculator/issues/5) |
| 5 – Nutzungsqualität | Versorgungsübersicht, Kaufkraft und Inflation, verständliche Warnungen, mobile Bedienung, konsistentes Design, Szenariovergleich | Teilweise umgesetzt, [#9](https://github.com/FelixGrueter/retirement-calculator/issues/9), [#7](https://github.com/FelixGrueter/retirement-calculator/issues/7) |
| 6 – Fortgeschrittene Planung | Sensitivität, Renditebandbreiten, Monte-Carlo-Simulation, Entnahmestrategien und Risikodarstellung | Später, [#6](https://github.com/FelixGrueter/retirement-calculator/issues/6) |

## Querschnittsthemen (laufend)
- Automatisierte Regressions- und UI-Tests, Release-Prozess, fachliche Referenzrechnungen [#2](https://github.com/FelixGrueter/retirement-calculator/issues/2).
- Architektur/Lizenzentscheidung und Open-Source-Evaluierung [#3](https://github.com/FelixGrueter/retirement-calculator/issues/3), [#8](https://github.com/FelixGrueter/retirement-calculator/issues/8); erste Recherche und Entscheidung zur eigenen Engine dokumentiert, vollständige Lizenzentscheidung und weitergehende Prüfung offen.
- [Projektregeln](../AGENTS.md), [AVD-Rechtsbasis und Grenzen](AVD-2027.md), [vertiefte Recherche](ROADMAP-AND-RESEARCH.md).

## Erfolgskriterien
- Beide Berechnungswege nutzen dieselben nachvollziehbaren Zahlungsströme und liefern konsistente Ergebnisse.
- Eingabefehler, Unterdeckungen und Annahmen werden verständlich sichtbar; keine implizite Garantie.
- Änderungen wirken sofort, nur ausdrücklich verknüpfte Termine ändern sich automatisch.
- Ergebnisse können gesichert, nachvollzogen und mit unabhängigen Testrechnungen überprüft werden.
