# Projektregeln für retirement-calculator

## UX: Der Rechner denkt mit
- Nie ungefragt Beispielwerte oder Standardbeträge in neue Nutzerfelder schreiben.
- Bei jeder neuen oder überarbeiteten Eingabe prüfen, ob der vorhandene Planungskontext sinnvolle Vorschläge ermöglicht. Geburtsmonat, Alter, gewählter Rentenbeginn, bekannte Start- und Enddaten sowie Berechnungshorizont wiederverwenden.
- Datums- und Altersvorschläge als freiwillige, direkt anklickbare Schnellauswahl mit konkretem Monat/Jahr anzeigen. Beispiele: Sparphase bis vor den 18. Geburtstag, AVD-Sparbeginn ab 18, Rentenentnahme ab geplantem Rentenbeginn, Versorgung bis 85/90/95. Manuelle Eingabe bleibt möglich.
- Übernommene Werte nicht stillschweigend ändern, wenn sich die Ausgangsdaten ändern. Vorschläge dagegen stets dynamisch neu berechnen. Offensichtliche Datumsgrenzen berücksichtigen. In Onboarding und Schnellzugriff dieselben Regeln und Komponenten verwenden.
- Gesetzliche Orientierung (Rechtsstand, Annahmen, Quellen) von Nutzerwunsch und geprüftem individuellem Anspruch klar trennen.
- Bestehende Daten und Berechnungswege erhalten. Für neue Regeln automatisierte Tests einschließlich Randfällen, Kalendergrenzen, Mehrparteienzuordnung und fachlicher Annahmen schreiben. Vor Veröffentlichung Regressionstests und UI-Pfade prüfen.

Siehe [Roadmap](docs/ROADMAP-AND-RESEARCH.md) und [AVD-Rechenkern](docs/AVD-2027.md).
