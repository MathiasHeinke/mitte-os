import XCTest
@testable import Mitte

final class MitteTests: XCTestCase {
    func testDreiUpdatezustaendeUndUngueltigeZiele() throws {
        func regeln(_ minimum: Int, _ ziel: String = "https://apps.apple.com/de/app/id123456") -> Versionen {
            Versionen(minimumBuild: minimum, latestBuild: 140, latestVersion: "1.4.0", updateUrl: URL(string: ziel)!)
        }
        let v = regeln(120)
        XCTAssertEqual(try v.pruefen(119), .erforderlich)
        XCTAssertEqual(try v.pruefen(120), .empfohlen)
        XCTAssertEqual(try v.pruefen(139), .empfohlen)
        XCTAssertEqual(try v.pruefen(140), .aktuell)
        XCTAssertEqual(try v.pruefen(141), .aktuell)
        XCTAssertThrowsError(try regeln(141).pruefen(120))
        XCTAssertThrowsError(try regeln(0).pruefen(120))
        for url in ["https://apps.apple.com.example.org/app/id123", "http://apps.apple.com/app/id123",
                    "https://apps.apple.com/app/id123?url=https://example.org", "https://testflight.apple.com/"] {
            XCTAssertThrowsError(try regeln(120, url).pruefen(120))
        }
    }

    func testVertragUndHeader() throws {
        let id = "21f21cf3-afeb-44d1-b76b-247e4c384a95"
        let pfad = "tasks/" + id + "/status"
        let daten: JSON = ["fassung": 7, "status": "arbeit"]
        let anfrage = try MobilAPI.anfrage(pfad, methode: "PUT", build: 120, daten: daten,
                                           token: "Beispiel", schluessel: id.uppercased())
        XCTAssertEqual(anfrage.url?.absoluteString, Dienstziel.ursprung + "/api/v1/" + pfad)
        XCTAssertEqual(anfrage.value(forHTTPHeaderField: "X-Mitte-Build"), "120")
        XCTAssertEqual(anfrage.value(forHTTPHeaderField: "Authorization"), "Bearer Beispiel")
        XCTAssertEqual(anfrage.value(forHTTPHeaderField: "Idempotency-Key"), id)
        XCTAssertFalse(anfrage.httpShouldHandleCookies)
        XCTAssertEqual(try JSONDecoder().decode(JSON.self, from: XCTUnwrap(anfrage.httpBody)), daten)
        XCTAssertThrowsError(try MobilAPI.anfrage(pfad, methode: "PUT", build: 120, daten: daten,
                                                   token: "Beispiel", schluessel: nil))
        for ungueltig in ["../me", "/me", "https://example.org", "me#fragment", "auth/authorize", "tasks/{id}"] {
            XCTAssertThrowsError(try MobilAPI.anfrage(ungueltig, methode: "GET", build: 120, daten: nil,
                                                       token: "Beispiel", schluessel: nil))
        }
    }

    @MainActor
    func testRuecksprungUndLinks() async throws {
        let code = String(repeating: "a", count: 43)
        let basis = Anmeldung.rueckweg + "?iss=" + Dienstziel.ursprung + "&state=Test&code=" + code
        XCTAssertEqual(try Anmeldung.code(URL(string: basis)!, state: "Test"), code)
        XCTAssertThrowsError(try Anmeldung.code(URL(string: basis)!, state: "Falsch"))
        for wert in [basis + "&state=Test", basis + "#x", basis + "&error=denied",
                     basis.replacingOccurrences(of: "?iss=", with: "?iss=https://example.org/"),
                     basis.replacingOccurrences(of: "/auth/", with: "/fremd/")] {
            XCTAssertThrowsError(try Anmeldung.code(URL(string: wert)!, state: "Test"))
        }
        let id = UUID().uuidString.lowercased()
        XCTAssertEqual(Ziel.web(URL(string: Dienstziel.ursprung + "/os/aufgabe/" + id)!), Ziel(.aufgaben, id))
        XCTAssertEqual(Ziel.web(URL(string: Dienstziel.ursprung + "/os/konferenz/" + id)!), Ziel(.termine, id))
        XCTAssertEqual(Ziel.web(URL(string: Dienstziel.ursprung + "/os/nachrichten?nachricht=" + id)!), Ziel(.nachrichten, id))
        XCTAssertEqual(Ziel.web(URL(string: Dienstziel.ursprung + "/os/aufgaben/roadmap/" + id)!), Ziel(.roadmap, id))
        XCTAssertNil(Ziel.web(URL(string: Dienstziel.ursprung + "/os/mitglieder/bewerbungen")!))
        XCTAssertNil(Ziel.web(URL(string: "https://example.org/os/aufgaben")!))
        XCTAssertNil(Ziel.web(URL(string: Dienstziel.ursprung + "/os/aufgabe/..%2Fme")!))
    }

    @MainActor
    func testAufgabeWiederholungUndKonflikt() async throws {
        let test = Testbereich()
        let aufgabe = try XCTUnwrap(test.start["aufgaben"].liste.first { $0["nummer"].zahl == 108 })
        let pfad = "tasks/" + aufgabe.id
        let aenderung: JSON = ["fassung":aufgabe["fassung"], "status":"arbeit"]
        let neu = try test.schreiben(pfad + "/status", aenderung, "PUT", "A")
        XCTAssertEqual(try test.schreiben(pfad + "/status", aenderung, "PUT", "A"), neu)
        XCTAssertThrowsError(try test.schreiben(pfad + "/status", aenderung, "PUT", "B"))
        XCTAssertThrowsError(try test.schreiben("messages", ["inhalt":"Test"], "POST", "A"))
        let stand = try test.lesen(pfad)
        XCTAssertEqual(stand["status"], "arbeit")
        XCTAssertEqual(stand["person"], aufgabe["person"])
        XCTAssertEqual(stand["fassung"].zahl, aufgabe["fassung"].zahl + 1)
        XCTAssertEqual(try Testbereich().lesen(pfad)["status"], "offen")
    }

    @MainActor
    func testSperreRuecknahmeUndKontowechsel() async throws {
        let modell = MitteModell()
        modell.demoStarten()
        modell.entwuerfe["A"] = "Entwurf"
        modell.anhaenge["A"] = [Anhang(id: "123", name: "Test", art: "bild")]
        modell.demoVersion(.empfohlen)
        XCTAssertTrue(modell.updateHinweis)
        modell.spaeter()
        modell.demoVersion(.erforderlich)
        XCTAssertEqual(modell.phase, .gesperrt)
        XCTAssertEqual(modell.start, .null)
        XCTAssertEqual(modell.ich, .null)
        do { _ = try await modell.laden("home"); XCTFail("Sperre fehlt") } catch is CancellationError {}
        do { _ = try await modell.senden("messages", [:]); XCTFail("Schreibsperre fehlt") } catch is CancellationError {}
        modell.demoVersion(.aktuell)
        XCTAssertEqual(modell.entwuerfe["A"], "Entwurf")
        XCTAssertEqual(modell.phase, .bereit)
        XCTAssertFalse(modell.start["aufgaben"].liste.isEmpty)
        await modell.abmelden()
        XCTAssertEqual(modell.phase, .auswahl)
        XCTAssertTrue(modell.entwuerfe.isEmpty)
        XCTAssertTrue(modell.anhaenge.isEmpty)
        XCTAssertEqual(modell.start, .null)
    }

    @MainActor
    func testNachrichtAnhangUndAbstimmungBleibenImTestbereich() async throws {
        let test = Testbereich()
        let anhang: JSON = ["id":"abcd1234abcd1234","inhalt":"YWJj","format":"text/plain"]
        let daten: JSON = ["an":["Lea Hahn"],"inhalt":"Hallo!", "bilder":[anhang]]
        let neu = try test.schreiben("messages", daten, "POST", "A")
        XCTAssertEqual(try test.schreiben("messages", daten, "POST", "A"), neu)
        XCTAssertEqual(try test.lesen("messages").eintraege.filter { $0.id == neu.id }.count, 1)
        XCTAssertEqual(try test.datei("media/" + anhang.id), Data("abc".utf8))
        XCTAssertThrowsError(try Testbereich().datei("media/" + anhang.id))
        let pfad = "polls/" + (try XCTUnwrap(test.lesen("polls").eintraege.first)).id
        let stimmzettel: JSON = ["vorher":[0],"auswahl":[1]]
        XCTAssertEqual(try test.schreiben(pfad, stimmzettel, "PUT", "B")["eigene"], [1])
        XCTAssertThrowsError(try test.schreiben(pfad, stimmzettel, "PUT", "C"))
        XCTAssertThrowsError(try test.schreiben("calls", ["an":2], "POST", "D"))
    }

    @MainActor
    func testTerminGehoertDerOrganisatorin() async throws {
        let test = Testbereich()
        let id = UUID().uuidString.lowercased()
        let zeit = (Int(Date.now.timeIntervalSince1970 / 60) + 60) * 60_000
        let termin: JSON = ["vorgang":.string(id), "titel":"Beispiele prüfen", "zeiten":[.int(zeit)],
                            "dauer":30, "gaeste":[2], "ort":["art":"adresse","wert":"Halle"], "fest":true]
        let neu = try test.schreiben("events", termin, "POST", "A")
        XCTAssertEqual(neu.id, id)
        let pfad = "events/" + id
        let kalender = try test.datei(pfad + "/calendar")
        XCTAssertTrue(String(decoding: kalender, as: UTF8.self).contains("BEGIN:VEVENT"))
        let befehl: JSON = ["aktion":"absagen", "version":neu["version"]]
        XCTAssertTrue(try test.schreiben(pfad, befehl, "PUT", "B")["abgesagt"].bool)
        XCTAssertThrowsError(try test.schreiben(pfad, befehl, "PUT", "C"))
        let fremd = try XCTUnwrap(test.lesen("events").eintraege.first { $0["von"] != test.ich["id"] })
        let absage: JSON = ["aktion":"absagen","version":fremd["version"]]
        XCTAssertThrowsError(try test.schreiben("events/" + fremd.id, absage, "PUT", "D")) { error in
            XCTAssertEqual((error as? DienstFehler)?.status, 403)
        }
    }

    @MainActor
    func testEingebetteteUmfrageUndPersoenlicherHinweis() async throws {
        let test = Testbereich()
        let umfrage: JSON = ["titel":"Ort?", "optionen":["A","B"], "mehrfach":false, "ohneNamen":true, "frist":.null]
        let nachricht: JSON = ["an":["Lea Hahn"],"inhalt":"Wo treffen wir uns?", "umfrage":umfrage]
        let neu = try test.schreiben("messages", nachricht, "POST", "A")
        let pfad = "polls/" + neu.id + "?bereich=nachrichten&nr=0"
        XCTAssertEqual(try test.lesen(pfad)["teilnahmen"], 0)
        let ergebnis = try test.schreiben(pfad, ["vorher":[],"auswahl":[1]], "PUT", "B")
        XCTAssertEqual(ergebnis["teilnahmen"], 1)
        XCTAssertThrowsError(try test.lesen("polls/" + neu.id))
        XCTAssertThrowsError(try test.lesen("polls/" + neu.id + "?bereich=nachrichten&nr=1"))
        let hinweis = try XCTUnwrap(test.start["hinweise"].liste.first)
        _ = try test.schreiben("home/read", ["id":.string(hinweis.id)], "PUT", "C")
        XCTAssertFalse(test.start["hinweise"].liste.contains { $0.id == hinweis.id })
        XCTAssertTrue(Testbereich().start["hinweise"].liste.contains { $0.id == hinweis.id })
    }

    func testWiederholenNachGeschlossenemEditor() throws {
        var offen = OffeneVorgaenge()
        let inhalt: JSON = ["an":["Lea Hahn"],"inhalt":"Hallo"]
        let erster = try offen.beginnen("POST", "messages", inhalt)
        let zweiter = try offen.beginnen("POST", "messages", ["inhalt":"Hallo","an":["Lea Hahn"]])
        XCTAssertEqual(erster.schluessel, zweiter.schluessel)
        XCTAssertNotEqual(erster.schluessel, try offen.beginnen("POST", "messages", ["inhalt":"Anders"]).schluessel)
        offen.bestaetigen(erster)
        let neu = try offen.beginnen("POST", "messages", inhalt)
        XCTAssertNotEqual(erster.schluessel, neu.schluessel)
        offen.bestaetigen(zweiter)
        XCTAssertEqual(neu.schluessel, try offen.beginnen("POST", "messages", inhalt).schluessel)
    }
}
