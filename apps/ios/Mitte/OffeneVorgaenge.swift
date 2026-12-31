import CryptoKit
import Foundation

/// If delivery is unclear, the session keeps only checksum and UUID. A
/// reopened input uses these to find the same operation again.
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
