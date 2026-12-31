import XCTest

final class MitteUITests: XCTestCase {
    @MainActor
    private func start(largeText: Bool = false) -> XCUIApplication {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchArguments = ["-WithoutNetwork", "-AppleLanguages", "(de)", "-AppleLocale", "de_DE"]
        if largeText {
            app.launchArguments += ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXL"]
        }
        app.launch()
        XCTAssertTrue(app.wait(for: .runningForeground, timeout: 30))
        XCTAssertTrue(app.buttons["settings"].wait(for: \.isHittable, toEqual: true, timeout: 25))
        return app
    }

    @MainActor
    func testSignInWithoutNetwork() {
        let app = start()
        let login = app.buttons["sign-in"]
        XCTAssertTrue(login.waitForExistence(timeout: 10))
        XCTAssertFalse(login.isEnabled)
        XCTAssertFalse(app.buttons["testdaten"].exists)
        XCTAssertFalse(app.buttons["side-menu"].exists)
        XCTAssertFalse(app.tabBars.firstMatch.exists)
        XCUIDevice.shared.orientation = .landscapeLeft
        defer { XCUIDevice.shared.orientation = .portrait }
        XCTAssertTrue(app.buttons["settings"].wait(for: \.isHittable, toEqual: true, timeout: 12))
        XCTAssertTrue(login.exists)
        XCTAssertFalse(login.isEnabled)
    }

    @MainActor
    func testIconPreviewWithoutSystemChange() {
        let app = start()
        app.buttons["settings"].tap()
        let symbols = app.descendants(matching: .any).matching(identifier: "icon-picker").firstMatch
        XCTAssertTrue(symbols.wait(for: \.isHittable, toEqual: true, timeout: 15))
        XCTAssertFalse(app.staticTexts["Angemeldete Geräte"].exists)
        symbols.tap()
        let sunset = app.buttons["app-icon-Abendrot"]
        XCTAssertTrue(sunset.waitForExistence(timeout: 10))
        for _ in 0..<3 where !sunset.isHittable { app.swipeUp() }
        XCTAssertTrue(sunset.isHittable)
        sunset.tap()
        XCTAssertTrue(sunset.wait(for: \.isSelected, toEqual: true, timeout: 5))
        for motif in ["GipfelMitSchrift", "Lichtkante", "Gipfel", "Aussicht"] {
            XCTAssertTrue(app.buttons["app-icon-" + motif].exists)
        }
        let outlook = app.buttons["app-icon-Aussicht"]
        outlook.tap()
        XCTAssertTrue(outlook.wait(for: \.isSelected, toEqual: true, timeout: 5))
    }

    @MainActor
    func testSettingsWithLargeText() {
        let app = start(largeText: true)
        app.buttons["settings"].tap()
        let symbols = app.descendants(matching: .any).matching(identifier: "icon-picker").firstMatch
        XCTAssertTrue(symbols.waitForExistence(timeout: 15))
        XCTAssertFalse(app.tabBars.firstMatch.exists)
    }
}
