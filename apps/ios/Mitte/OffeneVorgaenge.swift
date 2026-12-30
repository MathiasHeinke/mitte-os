import CryptoKit
import Foundation

/// Bei unklarer Zustellung behält die Sitzung nur Prüfsumme und UUID.
/// Eine erneut geöffnete Eingabe findet damit denselben Vorgang wieder.
struct OffeneVorgaenge {
    struct Vorgang {
        let summe: Data
        let schluessel: String
    }

    private var offen: [Data:String] = [:]

    mutating func beginnen(_ methode: String, _ pfad: String, _ daten: JSON) throws -> Vorgang {
        let encoder = JSONEncoder()
        encoder.outputFormatting = .sortedKeys
        let inhalt = try encoder.encode([JSON.string(methode), .string(pfad), daten])
        let summe = Data(SHA256.hash(data: inhalt))
        let schluessel = offen[summe] ?? UUID().uuidString.lowercased()
        offen[summe] = schluessel
        return Vorgang(summe: summe, schluessel: schluessel)
    }

    mutating func bestaetigen(_ vorgang: Vorgang) {
        if offen[vorgang.summe] == vorgang.schluessel { offen[vorgang.summe] = nil }
    }
}
