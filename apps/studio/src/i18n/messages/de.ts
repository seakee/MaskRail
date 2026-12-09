import type { MessageOverrides } from './en'

export const deMessages = {
    'app.loading': 'Lokales Tool wird geladen…',
    'app.language': 'Sprache',

    'nav.primary': 'Hauptnavigation',
    'nav.home': 'Start',
    'nav.log': 'Log-Bereiniger',
    'nav.rules': 'Regeltester',
    'nav.privacy': 'Datenschutz',
    'nav.security': 'Sicherheit',
    'nav.selfHosting': 'Self-Hosting',
    'nav.localProcessing': 'Lokale Verarbeitung',

    'seo.home.title': 'MaskRail — Redaction-Tools nur im Browser',
    'seo.home.description': 'Open-Source-Tools zur Redaction, die lokal in deinem Browser laufen. Kein Upload. Kein Konto. Self-hostbar.',
    'seo.log.title': 'Log-Bereiniger — MaskRail',
    'seo.log.description': 'Logs vor dem Teilen lokal im Browser scannen und bereinigen.',
    'seo.rules.title': 'Regeltester — MaskRail',
    'seo.rules.description': 'MaskRail-Regelpakete lokal testen.',
    'seo.privacy.title': 'Datenschutz — MaskRail',
    'seo.privacy.description': 'Datenschutzversprechen und Grenzen der lokalen Verarbeitung in MaskRail.',
    'seo.security.title': 'Sicherheit — MaskRail',
    'seo.selfHosting.title': 'Self-Hosting — MaskRail',
    'seo.selfHosting.description': 'MaskRail selbst als statische Browser-Anwendung betreiben.',
    'seo.localProcessing.title': 'So funktioniert lokale Verarbeitung — MaskRail',

    'common.copied': 'Kopiert',
    'common.copyMarkdown': 'Markdown kopieren',
    'common.clear': 'Leeren',
    'common.undo': 'Rückgängig',
    'common.redo': 'Wiederholen',
    'common.enabled': 'Aktiviert',
    'common.noFindings': 'Noch keine Treffer.',
    'common.high': 'Hoch',
    'common.medium': 'Mittel',
    'common.low': 'Niedrig',
    'common.localProcessingLabel': 'Lokale Verarbeitung:',
    'common.localProcessingDefault': 'Die gesamte Verarbeitung findet lokal in deinem Browser statt. Es wird nichts hochgeladen.',

    'home.eyebrow': 'Open-Source-Arbeitsbereich für lokale Redaction',
    'home.cta.log': 'Log-Bereiniger testen',
    'home.tool.log.description': 'Logs, Konfigurationsdateien, Stacktraces und API-Ausgaben vor dem Posten auf Secrets prüfen.',

    'log.eyebrow': 'Log-Bereiniger',
    'log.title': 'Logs scannen und Secrets vor dem Posten redigieren.',
    'log.description': 'Füge Logs, Stacktraces, HAR, JSON, YAML, ENV, TOML oder Konfigurationsdateien ein. Prüfe die Treffer und exportiere sicheren Text.',
    'log.placeholder': 'Logs, .env-Dateien, API-Ausgaben oder Stacktraces hier einfügen. Nichts wird gespeichert oder hochgeladen.',
    'log.scan': 'Scannen',
    'log.redact': 'Redigieren',
    'log.rulePacks': 'Regelpakete',
    'log.downloadTxt': '.txt herunterladen',
    'log.downloadMd': '.md herunterladen',
    'log.outputPlaceholder': 'Das redigierte Ergebnis erscheint hier.',




    'rules.eyebrow': 'Regeltester',
    'rules.title': 'Regelpakete lokal testen.',
    'rules.description': 'Dieses Entwicklerwerkzeug validiert Redaction-Regeln, Beispiele und Paket-Schalter.',

    'privacy.eyebrow': 'Datenschutz',
    'privacy.title': 'Kein Upload. Kein Konto. Keine Inhaltserfassung.',
    'privacy.description': 'MaskRail ist so konzipiert, dass sensible Eingaben im Browser-Laufzeitkontext bleiben.',
    'privacy.commitments': 'Datenschutzversprechen',
    'privacy.logs': 'Logs werden in deinem Browser verarbeitet.',
    'privacy.noUpload': 'Das MVP lädt keine Dateiinhalte hoch.',
    'privacy.noLogin': 'Es ist kein Login erforderlich.',

    'security.eyebrow': 'Sicherheit',
    'security.title': 'Local-first-Sicherheitsmodell mit expliziten Grenzen.',
    'security.description': 'MaskRail reduziert das Risiko unbeabsichtigter Offenlegung, aber Nutzer müssen Ausgaben vor der Veröffentlichung prüfen.',
    'security.caveats': 'Wichtige Einschränkungen',
    'security.rulesMiss': 'Automatische Regeln können Secrets übersehen oder False Positives erzeugen.',
    'security.report': 'Melde Sicherheitsprobleme vertraulich gemäß SECURITY.md.',

    'selfHosting.eyebrow': 'Self-Hosting',
    'selfHosting.title': 'MaskRail als statische Browser-App bereitstellen.',
    'selfHosting.description': 'Einmal bauen und die statische Ausgabe beim bevorzugten Static-Hosting-Anbieter bereitstellen.',
    'selfHosting.commands': 'Befehle',
    'selfHosting.deploy': 'Stelle das erzeugte apps/studio/dist/-Verzeichnis auf Cloudflare Pages, Vercel, Netlify, internem Static Hosting oder einer anderen kontrollierten statischen Umgebung bereit.',

    'local.title': 'Wie browser-only Verarbeitung funktioniert.',
    'local.logs.title': 'Logs',
    'local.logs.body': 'Text wird mit lokalen TypeScript-Regeln gescannt und im Speicher redigiert.',
} satisfies MessageOverrides
