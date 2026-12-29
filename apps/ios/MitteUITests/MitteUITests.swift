import XCTest

final class MitteUITests: XCTestCase {
    @MainActor
    private func starten(mitAuswahl: Bool) -> XCUIApplication {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchArguments = ["-NurTestdaten", "-AppleLanguages", "(de)", "-AppleLocale", "de_DE"]
        if !mitAuswahl { app.launchArguments.append("-Beispieldaten") }
        app.launch()
        XCTAssertTrue(app.wait(for: .runningForeground, timeout: 30))
        if mitAuswahl {
            let auswahl = app.buttons["testdaten"]
            XCTAssertTrue(auswahl.wait(for: \.isHittable, toEqual: true, timeout: 20))
            XCTAssertFalse(app.buttons["live"].exists)
            auswahl.tap()
        }
        XCTAssertTrue(app.buttons["seitenmenue"].wait(for: \.isHittable, toEqual: true, timeout: 30),
                      "Der Arbeitsbereich mit Testdaten ist noch nicht bedienbar.")
        return app
    }

    @MainActor
    func testAufgabeBearbeiten() {
        let app = starten(mitAuswahl: true)
        app.tabBars.buttons["Aufgaben"].tap()
        let aufgabe = app.descendants(matching: .any).matching(identifier: "aufgabe-MIT-108").firstMatch
        XCTAssertTrue(aufgabe.waitForExistence(timeout: 6))
        aufgabe.tap()
        let status = app.buttons["aufgabenstatus"]
        XCTAssertTrue(status.wait(for: \.isHittable, toEqual: true, timeout: 8))
        XCTAssertEqual(status.value as? String, "Offen")
        status.tap()
        let inArbeit = app.buttons["In Arbeit"]
        XCTAssertTrue(inArbeit.wait(for: \.isHittable, toEqual: true, timeout: 8))
        inArbeit.tap()
        let gesetzt = NSPredicate(format: "value == %@", "In Arbeit")
        let pruefung = XCTNSPredicateExpectation(predicate: gesetzt, object: status)
        XCTAssertEqual(XCTWaiter.wait(for: [pruefung], timeout: 5), .completed)
    }

    @MainActor
    func testMenueUndUpdatesperre() {
        let app = starten(mitAuswahl: false)
        app.buttons["seitenmenue"].tap()
        let menu = app.buttons["Update simulieren"]
        XCTAssertTrue(menu.waitForExistence(timeout: 15))
        for _ in 0..<4 where !menu.isHittable { app.swipeUp() }
        XCTAssertTrue(menu.isHittable)
        menu.tap()
        let sperre = app.buttons["Update erforderlich"]
        XCTAssertTrue(sperre.wait(for: \.isHittable, toEqual: true, timeout: 15))
        sperre.tap()
        XCTAssertTrue(app.staticTexts["Update erforderlich"].waitForExistence(timeout: 15))
        XCTAssertFalse(app.tabBars.firstMatch.exists)
        XCTAssertFalse(app.buttons["seitenmenue"].exists)
        let zurueck = app.buttons["update-zuruecknehmen"]
        XCTAssertTrue(zurueck.wait(for: \.isHittable, toEqual: true, timeout: 15))
        zurueck.tap()
        XCTAssertTrue(app.buttons["seitenmenue"].wait(for: \.isHittable, toEqual: true, timeout: 20))
    }
}
