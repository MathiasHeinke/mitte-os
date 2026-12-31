// Generated with node apps/ios/tools/client.mjs from docs/api/ios-v1.yaml.
import Foundation

enum MobileAPI {
    private struct Rule {
        let session: Bool
        let payload: Bool
        let requestKey: Bool
    }
    private static let routes = [
        "GET app-config/ios": Rule(session: false, payload: false, requestKey: false),
        "GET auth/devices": Rule(session: true, payload: false, requestKey: false),
        "GET calls": Rule(session: true, payload: false, requestKey: false),
        "GET calls/{id}": Rule(session: true, payload: false, requestKey: false),
        "GET decisions": Rule(session: true, payload: false, requestKey: false),
        "GET discussions": Rule(session: true, payload: false, requestKey: false),
        "GET discussions/{id}": Rule(session: true, payload: false, requestKey: false),
        "GET documents": Rule(session: true, payload: false, requestKey: false),
        "GET events": Rule(session: true, payload: false, requestKey: false),
        "GET events/{id}": Rule(session: true, payload: false, requestKey: false),
        "GET events/{id}/calendar": Rule(session: true, payload: false, requestKey: false),
        "GET home": Rule(session: true, payload: false, requestKey: false),
        "GET me": Rule(session: true, payload: false, requestKey: false),
        "GET media/{id}": Rule(session: true, payload: false, requestKey: false),
        "GET members": Rule(session: true, payload: false, requestKey: false),
        "GET messages": Rule(session: true, payload: false, requestKey: false),
        "GET polls": Rule(session: true, payload: false, requestKey: false),
        "GET polls/{id}": Rule(session: true, payload: false, requestKey: false),
        "GET projects": Rule(session: true, payload: false, requestKey: false),
        "GET search": Rule(session: true, payload: false, requestKey: false),
        "GET tasks": Rule(session: true, payload: false, requestKey: false),
        "GET tasks/{id}": Rule(session: true, payload: false, requestKey: false),
        "GET teams": Rule(session: true, payload: false, requestKey: false),
        "POST auth/devices/{id}/revoke": Rule(session: true, payload: true, requestKey: false),
        "POST auth/revoke": Rule(session: false, payload: true, requestKey: false),
        "POST auth/token": Rule(session: false, payload: true, requestKey: false),
        "POST calls": Rule(session: true, payload: true, requestKey: false),
        "POST calls/{id}/end": Rule(session: true, payload: true, requestKey: false),
        "POST calls/{id}/join": Rule(session: true, payload: true, requestKey: false),
        "POST discussions": Rule(session: true, payload: true, requestKey: true),
        "POST discussions/{id}/replies": Rule(session: true, payload: true, requestKey: true),
        "POST events": Rule(session: true, payload: true, requestKey: false),
        "POST events/{id}/join": Rule(session: true, payload: true, requestKey: false),
        "POST messages": Rule(session: true, payload: true, requestKey: true),
        "POST tasks": Rule(session: true, payload: true, requestKey: true),
        "POST tasks/{id}/comments": Rule(session: true, payload: true, requestKey: true),
        "PUT discussions/{id}/preferences": Rule(session: true, payload: true, requestKey: true),
        "PUT discussions/{id}/vote": Rule(session: true, payload: true, requestKey: true),
        "PUT events/{id}": Rule(session: true, payload: true, requestKey: false),
        "PUT home/read": Rule(session: true, payload: true, requestKey: false),
        "PUT messages/{id}/read": Rule(session: true, payload: true, requestKey: true),
        "PUT polls/{id}": Rule(session: true, payload: true, requestKey: false),
        "PUT tasks/{id}": Rule(session: true, payload: true, requestKey: true),
        "PUT tasks/{id}/status": Rule(session: true, payload: true, requestKey: true),
    ]

    static func request(_ path: String, method: String, build: Int, payload: JSON?,
                        token: String?, requestKey: String?) throws -> URLRequest {
        let failure = ServiceError(status: 400)
        let route = String(path.prefix { $0 != "?" })
        let pattern = route.components(separatedBy: "/").map { part -> String in
            if route.hasPrefix("media/"), part.range(of: "^[a-f0-9]{16}$", options: .regularExpression) != nil { return "{id}" }
            if !route.hasPrefix("media/"), UUID(uuidString: part) != nil, part == part.lowercased() { return "{id}" }
            return part
        }.joined(separator: "/")
        guard build > 0, !path.contains("#"), !route.contains("{"),
              let rule = routes[method + " " + pattern],
              rule.session == (token != nil), rule.payload == (payload != nil),
              let url = URL(string: ServiceTarget.origin + "/api/v1/" + path),
              url.host == ServiceTarget.host else { throw failure }
        var request = URLRequest(url: url)
        request.httpMethod = method
        request.httpShouldHandleCookies = false
        request.setValue(String(build), forHTTPHeaderField: "X-Mitte-Build")
        if let token {
            guard !token.isEmpty, !token.contains(where: { $0.isWhitespace }) else { throw failure }
            request.setValue("Bearer " + token, forHTTPHeaderField: "Authorization")
        }
        if rule.requestKey {
            guard let id = requestKey, UUID(uuidString: id) != nil else { throw failure }
            request.setValue(id.lowercased(), forHTTPHeaderField: "Idempotency-Key")
        }
        if let payload {
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            let encoder = JSONEncoder()
            encoder.outputFormatting = .sortedKeys
            request.httpBody = try encoder.encode(payload)
        }
        return request
    }
}
