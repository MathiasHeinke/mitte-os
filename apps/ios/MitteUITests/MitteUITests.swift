import XCTest

final class MitteUITests: XCTestCase {
    @MainActor
    private func starten(grosseSchrift: Bool = false) -> XCUIApplication {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchArguments = ["-OhneNetz", "-AppleLanguages", "(de)", "-AppleLocale", "de_DE"]
        if grosseSchrift {
            app.launchArguments += ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXL"]
        }
        app.launch()
        XCTAssertTrue(app.wait(for: .runningForeground, timeout: 30))
        XCTAssertTrue(app.buttons["einstellungen"].wait(for: \.isHittable, toEqual: true, timeout: 25))
        return app
    }

    @MainActor
    func testAnmeldungOhneNetz() {
        let app = starten()
        let login = app.buttons["anmelden"]
        XCTAssertTrue(login.waitForExistence(timeout: 10))
        XCTAssertFalse(login.isEnabled)
        XCTAssertFalse(app.buttons["testdaten"].exists)
        XCTAssertFalse(app.buttons["seitenmenue"].exists)
        XCTAssertFalse(app.tabBars.firstMatch.exists)
        XCUIDevice.shared.orientation = .landscapeLeft
        defer { XCUIDevice.shared.orientation = .portrait }
        XCTAssertTrue(app.buttons["einstellungen"].wait(for: \.isHittable, toEqual: true, timeout: 12))
        XCTAssertTrue(login.exists)
        XCTAssertFalse(login.isEnabled)
    }

    @MainActor
    func testSymbolVorschauOhneSystemwechsel() {
        let app = starten()
        app.buttons["einstellungen"].tap()
        let symbole = app.descendants(matching: .any).matching(identifier: "symbol-auswahl").firstMatch
        XCTAssertTrue(symbole.wait(for: \.isHittable, toEqual: true, timeout: 15))
        XCTAssertFalse(app.staticTexts["Angemeldete Geräte"].exists)
        symbole.tap()
        let abendrot = app.buttons["app-symbol-Abendrot"]
        XCTAssertTrue(abendrot.waitForExistence(timeout: 10))
        for _ in 0..<3 where !abendrot.isHittable { app.swipeUp() }
        XCTAssertTrue(abendrot.isHittable)
        abendrot.tap()
        XCTAssertTrue(abendrot.wait(for: \.isSelected, toEqual: true, timeout: 5))
        for motiv in ["GipfelMitSchrift", "Lichtkante", "Gipfel", "Aussicht"] {
            XCTAssertTrue(app.buttons["app-symbol-" + motiv].exists)
        }
        let aussicht = app.buttons["app-symbol-Aussicht"]
        aussicht.tap()
        XCTAssertTrue(aussicht.wait(for: \.isSelected, toEqual: true, timeout: 5))
    }

    @MainActor
    func testEinstellungenMitGrosserSchrift() {
        let app = starten(grosseSchrift: true)
        app.buttons["einstellungen"].tap()
        let symbole = app.descendants(matching: .any).matching(identifier: "symbol-auswahl").firstMatch
        XCTAssertTrue(symbole.waitForExistence(timeout: 15))
        XCTAssertFalse(app.tabBars.firstMatch.exists)
    }
}
