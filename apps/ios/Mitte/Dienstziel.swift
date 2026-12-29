import Foundation

/// Der signierte Build bestimmt das Ziel, nie ein Link, ein Testkonto oder eine Eingabe.
enum Dienstziel {
    static let host = Bundle.main.object(forInfoDictionaryKey: "MITTEDienst") as? String ?? ""
    static let ursprung = "https://" + host
    static let live = host == "mitte.de"
    static var freigegeben: Bool {
        guard Bundle.main.object(forInfoDictionaryKey: "MITTENetz") as? String == "JA",
              host.range(of: #"^[a-z0-9][a-z0-9-]*(\.[a-z0-9][a-z0-9-]*)+$"#, options: .regularExpression) != nil,
              live || host.hasPrefix("iphone-test.") else { return false }
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("-NurTestdaten") ||
            ProcessInfo.processInfo.environment["XCTestConfigurationFilePath"] != nil { return false }
        #endif
        return true
    }
}
