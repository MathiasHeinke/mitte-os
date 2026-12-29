import UIKit

/// Eine eigene, kurzlebige Kopie. Kein Netz, keine Zugangsdaten und kein gemeinsamer Cache.
@MainActor
final class Testbereich {
    private var tabellen: [String:[JSON]]
    private var dateien = [String:Data]()
    private var antworten = [String:JSON]()
    private var ausgefuehrt = [String:(String,JSON,JSON)]()
    let ich: JSON = ["id":1, "name":"Kim Meyer", "verwaltung":false,
                     "aktionen":["tasks","discussions","messages","polls","events"]]
    private var zeit: Int { Int(Date().timeIntervalSince1970 * 1000) }

    init() {
        let jetzt = Int(Date().timeIntervalSince1970 * 1000)
        func datum(_ wert: JSON, _ feld: String = "") -> JSON {
            switch wert {
            case .int(let n) where feld == "zeit" || feld == "zeiten": return .int(jetzt + n * 60_000)
            case .array(let a): return .array(a.map { datum($0, feld) })
            case .object(let o): return .object(o.reduce(into: [String:JSON]()) { $0[$1.key] = datum($1.value, $1.key) })
            default: return wert
            }
        }
        let quelle = Bundle.main.url(forResource: "Testdaten", withExtension: "json")
        let inhalt = quelle.flatMap { try? Data(contentsOf: $0) }
        let wurzel = inhalt.flatMap { try? JSONDecoder().decode(JSON.self, from: $0) } ?? .null
        tabellen = datum(wurzel).objekt.mapValues { $0.liste }
        if let id = umfragen.first?.id {
            antworten[id] = ["beendet":false, "teilnahmen":25, "eigene":[0],
                             "ergebnis":[["anzahl":13],["anzahl":8],["anzahl":4]]]
        }
    }

    private var umfragen: [JSON] { (tabellen["discussions"] ?? []).filter { $0["umfrage"] != .null } }

    var start: JSON {
        let meine = (tabellen["tasks"] ?? []).filter {
            $0["person"] == ich["name"] && ["offen","arbeit"].contains($0["status"].text)
        }
        let neu = (tabellen["messages"] ?? []).filter { !$0["gelesen"].bool }
        let termine = (tabellen["events"] ?? []).filter {
            !$0["abgesagt"].bool && $0["zeit"].zahl > 0 && $0["zeit"].zahl + $0["dauer"].zahl * 60000 > zeit
        }
            .sorted { $0["zeit"].zahl < $1["zeit"].zahl }
        return ["aufgaben":.array(meine), "termine":.array(Array(termine.prefix(1))),
                "abstimmungen":.array(umfragen), "ungelesen":.int(neu.count),
                "hinweise":.array(tabellen["hinweise"] ?? [])]
    }

    func datei(_ pfad: String) throws -> Data {
        if pfad == "media/0000000000000001", let bild = UIImage(named: "Teilhabe")?.pngData() { return bild }
        if let daten = dateien[pfad] { return daten }
        if pfad.hasPrefix("events/") && pfad.hasSuffix("/calendar") {
            let termin = try lesen(String(pfad.dropLast(9)))
            let format = DateFormatter()
            format.locale = Locale(identifier: "en_US_POSIX")
            format.timeZone = TimeZone(secondsFromGMT: 0)
            format.dateFormat = "yyyyMMdd'T'HHmmss'Z'"
            let titel = termin.titel.replacingOccurrences(of: "\r", with: "").replacingOccurrences(of: "\n", with: " ")
            let werte = ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//MITTE//Test//DE","BEGIN:VEVENT",
                         "UID:\(termin.id)@example.org","DTSTAMP:" + format.string(from: Date()),
                         "DTSTART:" + format.string(from: termin.zeitpunkt),"DURATION:PT\(termin["dauer"].zahl)M",
                         "SUMMARY:Test · " + titel,"END:VEVENT","END:VCALENDAR",""]
            return Data(werte.joined(separator: "\r\n").utf8)
        }
        throw DienstFehler(status: 404)
    }

    func lesen(_ pfad: String) throws -> JSON {
        guard let u = URLComponents(string: pfad) else { throw DienstFehler(status: 400) }
        func parameter(_ name: String) -> String? { u.queryItems?.first(where: { $0.name == name })?.value }
        let teile = u.path.split(separator: "/").map(String.init)
        guard let art = teile.first else { throw DienstFehler(status: 404) }
        if art == "me" { return ich }
        if art == "home" { return start }
        if art == "calls" { return ["anruf":.null] }
        var liste = tabellen[art] ?? []
        if art == "polls" {
            liste = umfragen
            if teile.count == 2 { return try abstimmort(pfad).stand }
        }
        if art == "search" {
            let frage = parameter("q") ?? ""
            for tabelle in ["tasks","discussions","projects","members","documents","messages","teams"] {
                for e in tabellen[tabelle] ?? [] {
                    let titel = e.titel.isEmpty ? (e.name.isEmpty ? e["von"].text : e.name) : e.titel
                    let nr = tabelle == "tasks" ? String(format: "MIT-%02d", e["nummer"].zahl) : ""
                    if [titel,e.inhalt,nr,e["person"].text].contains(where: { $0.localizedCaseInsensitiveContains(frage) }) {
                        liste.append(["id":.string(e.id),"art":.string(tabelle),"titel":.string(titel),"inhalt":e["inhalt"]])
                    }
                }
            }
        }
        if teile.count == 2 {
            guard let eintrag = liste.first(where: { $0.id == teile[1] }) else { throw DienstFehler(status: 404) }
            return eintrag
        }
        if art == "tasks" && (parameter("mine") == "1" || parameter("hilfe") == "1") {
            liste = liste.filter { ["offen", "arbeit"].contains($0["status"].text) }
            if parameter("mine") == "1" { liste = liste.filter { $0["person"] == ich["name"] } }
            if parameter("hilfe") == "1" { liste = liste.filter { $0["hilfe"] != .null } }
        }
        if parameter("gemerkt") == "1" { liste = liste.filter { $0["gemerkt"].bool } }
        if let wert = parameter("abgeschlossen") { liste = liste.filter { $0["abgeschlossen"].bool == (wert == "1") } }
        return ["eintraege":.array(liste)]
    }

    func schreiben(_ pfad: String, _ d: JSON, _ methode: String, _ key: String) throws -> JSON {
        if let (vorher, daten, ergebnis) = ausgefuehrt[key] {
            guard vorher == methode + pfad, d == daten else { throw DienstFehler(status: 409) }
            return ergebnis
        }
        let wert = try aendern(pfad, d)
        for bild in d["bilder"].liste {
            dateien["media/" + bild.id] = Data(base64Encoded: bild.inhalt)
        }
        ausgefuehrt[key] = (methode + pfad,d,wert)
        return wert
    }

    private func aendern(_ pfad: String, _ d: JSON) throws -> JSON {
        let weg = pfad.split(separator: "/").map(String.init)
        guard let art = weg.first else { throw DienstFehler(status: 400) }
        if art == "calls" || weg.last == "join" { throw DienstFehler(status: 403, code: "DEMO") }
        if pfad == "home/read" {
            guard !d["id"].text.isEmpty else { throw DienstFehler(status: 400) }
            tabellen["hinweise"]?.removeAll { $0.id == d["id"].text }
            return .null
        }
        if art == "polls", weg.count == 2 { return try abstimmen(pfad, d) }
        var liste = tabellen[art] ?? []
        let neu = art == "events" && !d["vorgang"].text.isEmpty ? d["vorgang"].text : UUID().uuidString.lowercased()
        let id = weg.count > 1 ? weg[1] : neu
        let index = liste.firstIndex { $0.id == id }
        if weg.count == 1 && index != nil { throw DienstFehler(status: 409) }
        if weg.count > 1 && index == nil { throw DienstFehler(status: 404) }
        var e: JSON = index.map { liste[$0] } ?? ["id":.string(id),"zeit":.int(zeit),"fassung":0]
        if d["fassung"] != .null && d["fassung"] != e["fassung"] { throw DienstFehler(status: 409) }
        let person = ich["name"]
        var beitrag: JSON = ["person":person, "inhalt":d["inhalt"], "zeit":.int(zeit)]
        if d["umfrage"] != .null {
            if weg.last == "comments" || weg.last == "replies" {
                beitrag["umfrage"] = d["umfrage"]
            } else if art == "tasks" || art == "messages" {
                guard e["umfrage"] == .null else { throw DienstFehler(status: 403) }
                e["umfrage"] = d["umfrage"]
            }
        }
        switch art {
        case "tasks":
            if weg.last == "comments" {
                e["kommentare"] = .array(e["kommentare"].liste + [beitrag])
            } else {
                if index == nil {
                    e["nummer"] = .int((liste.map { $0["nummer"].zahl }.max() ?? 0) + 1)
                    e["erstelltVon"] = person
                    e["status"] = "offen"
                    e["prioritaet"] = "normal"
                }
                for feld in ["titel","inhalt","person","projekt","status","prioritaet","release"] where d[feld] != .null {
                    e[feld] = d[feld]
                }
                if e["status"] == "arbeit" && e["person"].text.isEmpty { throw DienstFehler(status: 400) }
            }
        case "messages":
            if index == nil { e["von"] = person; e["an"] = d["an"]; e["inhalt"] = d["inhalt"] }
            e["gelesen"] = true
        case "discussions":
            if e["abgeschlossen"].bool && (weg.last == "vote" || weg.last == "replies") {
                throw DienstFehler(status: 403)
            }
            switch weg.last {
            case "preferences":
                if d["art"] == "gelesen" {
                    e["gelesen"] = d["anzahl"]
                    tabellen["hinweise"]?.removeAll { $0["ziel"].text.hasPrefix("frage/" + id) }
                } else { e[d["art"] == "abos" ? "abo" : "gemerkt"] = d["aktiv"] }
            case "replies":
                beitrag["antwortAuf"] = d["antwortAuf"]
                e["beitraege"] = .array(e["beitraege"].liste + [beitrag])
                e["abo"] = true
            case "vote":
                var liste = [e] + e["beitraege"].liste
                let pos = d["nummer"].zahl
                guard liste.indices.contains(pos) else { throw DienstFehler(status: 400) }
                let differenz = d["stimme"].zahl - liste[pos]["stimme"].zahl
                liste[pos]["punkte"] = .int(liste[pos]["punkte"].zahl + differenz)
                liste[pos]["stimme"] = d["stimme"]
                e = liste.removeFirst()
                e["beitraege"] = .array(liste)
            default:
                e["titel"] = d["titel"]; e["person"] = person; e["inhalt"] = d["inhalt"]
                e["projekt"] = d["projekt"]; e["abo"] = true; e["beitraege"] = []
                if d["umfrage"] != .null {
                    e["umfrage"] = d["umfrage"]
                    let optionen = d["umfrage"]["optionen"].liste.map { _ -> JSON in ["anzahl":0] }
                    antworten[id] = ["beendet":false,"teilnahmen":0,"eigene":[],"ergebnis":.array(optionen)]
                }
            }
        case "events":
            if index == nil {
                e["titel"] = d["titel"]; e["von"] = ich["id"]; e["dauer"] = d["dauer"]
                e["ort"] = d["ort"]; e["kreis"] = .array([ich["id"]] + d["gaeste"].liste)
                e["zeiten"] = d["zeiten"]; e["version"] = 1; e["folge"] = 1
                e["zeit"] = d["fest"].bool ? (d["zeiten"].liste.first ?? .null) : .null
                e["abgesagt"] = false
            } else {
                guard !e["abgesagt"].bool, e["version"] == d["version"] else { throw DienstFehler(status: 409) }
                switch d["aktion"].text {
                case "antwort":
                    var werte = e["antworten"][ich.id].liste
                    if werte.isEmpty { werte = Array(repeating: .null, count: e["zeiten"].liste.count) }
                    guard e["zeit"].zahl == 0, let i = e["zeiten"].liste.firstIndex(of: d["zeit"]),
                          werte.indices.contains(i), werte[i] == d["vorher"] else { throw DienstFehler(status: 409) }
                    werte[i] = d["wahl"]
                    e["antworten"][ich.id] = .array(werte)
                case "festlegen":
                    guard e["von"] == ich["id"] else { throw DienstFehler(status: 403) }
                    guard e["zeiten"].liste.contains(d["zeit"]) else { throw DienstFehler(status: 409) }
                    e["zeit"] = d["zeit"]; e["ort"] = d["ort"]
                case "teilnahme":
                    guard e["folge"] == d["folge"], e["teilnahmen"][ich.id]["zeit"] == d["vorher"] else {
                        throw DienstFehler(status: 409)
                    }
                    e["teilnahmen"][ich.id] = ["wahl":d["wahl"],"zeit":.int(zeit)]
                case "absagen":
                    guard e["von"] == ich["id"] else { throw DienstFehler(status: 403) }
                    if e["zeit"].zahl > 0 {
                        guard e["zeit"].zahl + e["dauer"].zahl * 60000 > zeit else { throw DienstFehler(status: 409) }
                        e["folge"] = .int(e["folge"].zahl + 1)
                    }
                    e["abgesagt"] = true
                default: throw DienstFehler(status: 400)
                }
                e["version"] = .int(e["version"].zahl + 1)
            }
        default: throw DienstFehler(status: 404)
        }
        if weg.last != "preferences" { e["fassung"] = .int(e["fassung"].zahl + 1) }
        if let index { liste[index] = e } else { liste.insert(e,at:0) }
        tabellen[art] = liste
        return art == "events" ? e : ["id":e["id"], "fassung":e["fassung"]]
    }

    // Dieselbe UUID kann mehrere Abstimmungen enthalten. Antwortnummern zählen
    // einschließlich gelöschter Beiträge, damit der Ort über die Zeit stabil bleibt.
    private func abstimmort(_ pfad: String) throws -> (schluessel: String, stand: JSON, mehrfach: Bool) {
        guard let u = URLComponents(string: pfad), let teil = u.path.split(separator: "/").last else {
            throw DienstFehler(status: 400)
        }
        let id = String(teil)
        let bereich = u.queryItems?.first(where: { $0.name == "bereich" })?.value ?? "fragen"
        let nr = Int(u.queryItems?.first(where: { $0.name == "nr" })?.value ?? "0") ?? -1
        let tabellenname = ["fragen":"discussions", "aufgaben":"tasks", "nachrichten":"messages"]
        guard nr >= 0, let tabelle = tabellenname[bereich],
              let eintrag = tabellen[tabelle]?.first(where: { $0.id == id }) else { throw DienstFehler(status: 404) }
        let quelle: JSON
        if nr == 0 { quelle = eintrag }
        else {
            let folge = eintrag[bereich == "fragen" ? "beitraege" : "kommentare"].liste
            guard folge.indices.contains(nr - 1) else { throw DienstFehler(status: 404) }
            quelle = folge[nr - 1]
        }
        let umfrage = quelle["umfrage"]
        guard !quelle["geloescht"].bool, !umfrage.objekt.isEmpty else { throw DienstFehler(status: 404) }
        let schluessel = bereich == "fragen" && nr == 0 ? id : bereich + "/" + id + "/" + String(nr)
        let optionen = umfrage["optionen"].liste.map { _ -> JSON in ["anzahl":0] }
        var stand: JSON = antworten[schluessel] ?? ["teilnahmen":0, "eigene":[], "ergebnis":.array(optionen)]
        let frist = umfrage["frist"].zahl
        stand["beendet"] = .bool(eintrag["abgeschlossen"].bool || (frist > 0 && frist <= zeit))
        return (schluessel, stand, umfrage["mehrfach"].bool)
    }

    private func abstimmen(_ pfad: String, _ d: JSON) throws -> JSON {
        let ort = try abstimmort(pfad)
        var wert = ort.stand
        guard !wert["beendet"].bool else { throw DienstFehler(status: 403) }
        guard wert["eigene"] == d["vorher"] else { throw DienstFehler(status: 409) }
        var ergebnis = wert["ergebnis"].liste
        let alt = wert["eigene"].liste, neu = d["auswahl"].liste
        guard !ergebnis.isEmpty, ort.mehrfach || neu.count <= 1,
              Set(neu.map(\.zahl)).count == neu.count,
              neu.allSatisfy({ $0 == .int($0.zahl) && ergebnis.indices.contains($0.zahl) }) else {
            throw DienstFehler(status: 400)
        }
        for i in ergebnis.indices {
            let diff = (neu.contains(.int(i)) ? 1 : 0) - (alt.contains(.int(i)) ? 1 : 0)
            ergebnis[i]["anzahl"] = .int(ergebnis[i]["anzahl"].zahl + diff)
        }
        wert["teilnahmen"] = .int(wert["teilnahmen"].zahl + (alt.isEmpty ? 1 : 0) - (neu.isEmpty ? 1 : 0))
        wert["eigene"] = .array(neu)
        wert["ergebnis"] = .array(ergebnis)
        antworten[ort.schluessel] = wert
        return wert
    }
}
