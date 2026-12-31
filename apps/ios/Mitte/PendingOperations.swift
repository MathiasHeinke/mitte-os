import CryptoKit
import Foundation

/// If delivery is unclear, the session keeps only checksum and UUID. A
/// reopened input uses these to find the same operation again.
struct PendingOperations {
    struct PendingOperation {
        let digest: Data
        let requestKey: String
    }

    private var open: [Data:String] = [:]

    mutating func begin(_ method: String, _ path: String, _ payload: JSON) throws -> PendingOperation {
        let encoder = JSONEncoder()
        encoder.outputFormatting = .sortedKeys
        let content = try encoder.encode([JSON.string(method), .string(path), payload])
        let digest = Data(SHA256.hash(data: content))
        let requestKey = open[digest] ?? UUID().uuidString.lowercased()
        open[digest] = requestKey
        return PendingOperation(digest: digest, requestKey: requestKey)
    }

    mutating func confirm(_ operation: PendingOperation) {
        if open[operation.digest] == operation.requestKey { open[operation.digest] = nil }
    }
}
