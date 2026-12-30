import Foundation

/// Dieselbe feste Herkunft für API, Systemanmeldung, App-Links und Schlüsselbund.
enum Dienstziel {
    static let host = "mitte.de"
    static let ursprung = "https://" + host

    static func erlaubt(dienst: String?, netz: String?) -> Bool {
        dienst == host && netz == "JA"
    }

    static var freigegeben: Bool {
        #if DEBUG
        let prozess = ProcessInfo.processInfo
        if prozess.arguments.contains("-OhneNetz") || prozess.environment["XCTestConfigurationFilePath"] != nil {
            return false
        }
        #endif
        return erlaubt(dienst: Bundle.main.object(forInfoDictionaryKey: "MITTEDienst") as? String,
                       netz: Bundle.main.object(forInfoDictionaryKey: "MITTENetz") as? String)
    }

    static func gueltigerSchluessel(_ wert: String) -> Bool {
        wert.utf8.count == 43 && wert.utf8.allSatisfy {
            (65...90).contains($0) || (97...122).contains($0) || (48...57).contains($0) || $0 == 45 || $0 == 95
        }
    }
}
