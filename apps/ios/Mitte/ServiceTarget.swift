import Foundation

/// The same fixed origin for API, system login, app links, and keychain.
enum ServiceTarget {
    static let host = "mitte.de"
    static let origin = "https://" + host

    static func allowed(service: String?, network: String?) -> Bool {
        service == host && network == "YES"
    }

    static var enabled: Bool {
        #if DEBUG
        let process = ProcessInfo.processInfo
        if process.arguments.contains("-WithoutNetwork") || process.environment["XCTestConfigurationFilePath"] != nil {
            return false
        }
        #endif
        return allowed(service: Bundle.main.object(forInfoDictionaryKey: "MITTEService") as? String,
                       network: Bundle.main.object(forInfoDictionaryKey: "MITTENetwork") as? String)
    }

    static func validToken(_ value: String) -> Bool {
        value.utf8.count == 43 && value.utf8.allSatisfy {
            (65...90).contains($0) || (97...122).contains($0) || (48...57).contains($0) || $0 == 45 || $0 == 95
        }
    }
}
