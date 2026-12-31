import XCTest
@testable import Mitte

final class ColumnTests: XCTestCase {
    func testWidthChangeKeepsSelectionAndHistory() {
        let list = Destination(.tasks, "meine")
        let detail = Destination(.tasks, "42")
        let path = [list, detail, Destination(.projects, "17")]
        for width in [320, 375, 402, 490, 600, 632, 633, 680, 720, 790, 920, 1024, 420] {
            let plan = ColumnPlan(area: .start, route: path, width: CGFloat(width), typeFactor: 1, accessible: false)
            XCTAssertEqual(plan.list + plan.detail, path)
            if width >= 633 {
                XCTAssertTrue(plan.isSplit)
                XCTAssertEqual(plan.list, [list])
                XCTAssertEqual(plan.detail.first, detail)
                XCTAssertGreaterThanOrEqual(plan.listWidth, 292)
                XCTAssertGreaterThanOrEqual(CGFloat(width) - plan.listWidth - 1, 340)
            } else {
                XCTAssertFalse(plan.isSplit)
                XCTAssertEqual(plan.list, path)
            }
        }
    }

    func testHomeOverviewAndLargeText() {
        func plan(_ area: Area, _ factor: CGFloat, _ large: Bool) -> ColumnPlan {
            ColumnPlan(area: area, route: [], width: 750, typeFactor: factor, accessible: large)
        }
        XCTAssertTrue(plan(.start, 1, false).wide)
        XCTAssertFalse(plan(.start, 1, false).isSplit)
        for tab in Area.tabs.dropFirst() {
            XCTAssertTrue(plan(tab, 1, false).isSplit)
            XCTAssertFalse(plan(tab, 1.3, false).isSplit)
            XCTAssertFalse(plan(tab, 1, true).isSplit)
        }
    }
}
