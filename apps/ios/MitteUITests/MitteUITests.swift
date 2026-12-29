import XCTest

final class MitteUITests: XCTestCase {
    @MainActor
    private func starten() -> XCUIApplication {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchArguments = ["-NurTestdaten", "-AppleLanguages", "(de)", "-AppleLocale", "de_DE"]
        app.launch()
        let auswahl = app.buttons["testdaten"]
        XCTAssertTrue(auswahl.waitForExistence(timeout: 10))
        XCTAssertFalse(app.buttons["live"].exists)
        auswahl.tap()
        XCTAssertTrue(app.buttons["seitenmenue"].waitForExistence(timeout: 8))
        return app
    }

    @MainActor
    func testAufgabeBearbeiten() {
        let app = starten()
        app.tabBars.buttons["Aufgaben"].tap()
        let aufgabe = app.descendants(matching: .any).matching(identifier: "aufgabe-MIT-108").firstMatch
        XCTAssertTrue(aufgabe.waitForExistence(timeout: 6))
        aufgabe.tap()
        let status = app.buttons["aufgabenstatus"]
        XCTAssertTrue(status.waitForExistence(timeout: 6))
        status.tap()
        app.buttons["In Arbeit"].tap()
        let gesetzt = NSPredicate(format: "label CONTAINS %@", "In Arbeit")
        let pruefung = XCTNSPredicateExpectation(predicate: gesetzt, object: status)
        XCTAssertEqual(XCTWaiter.wait(for: [pruefung], timeout: 5), .completed)
    }

    @MainActor
    func testMenueUndUpdatesperre() {
        let app = starten()
        app.buttons["seitenmenue"].tap()
        let menu = app.buttons["Update simulieren"]
        for _ in 0..<4 where !menu.isHittable { app.swipeUp() }
        XCTAssertTrue(menu.isHittable)
        menu.tap()
        app.buttons["Update erforderlich"].tap()
        XCTAssertTrue(app.staticTexts["Update erforderlich"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.tabBars.firstMatch.exists)
        XCTAssertFalse(app.buttons["seitenmenue"].exists)
        app.buttons["Update simulieren"].tap()
        XCTAssertTrue(app.buttons["seitenmenue"].waitForExistence(timeout: 5))
    }
}
