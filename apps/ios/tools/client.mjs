// Without external dependencies. The contract uses the JSON notation of YAML 1.2.
import {readFileSync,writeFileSync} from 'node:fs'

const source=new URL('../../../docs/api/ios-v1.yaml',import.meta.url)
const target=new URL('../Mitte/MobileAPI.swift',import.meta.url)
const contract=JSON.parse(readFileSync(source,'utf8'))
const base=new URL(contract.servers[0].url)
const routes=[]
for (const [path,methods] of Object.entries(contract.paths)) {
  for (const [method,operation] of Object.entries(methods)) {
    const session=(operation.security??contract.security).length>0
    const key=operation.parameters.some(p=>p.$ref==='#/components/parameters/Vorgang')
    const name=method.toUpperCase()+' '+path.slice(1)
    if (!/^(GET|POST|PUT) [a-z0-9/{}-]+$/.test(name)) throw new Error(name)
    routes.push('        "'+name+'": Rule(session: '+session+', payload: '+!!operation.requestBody+', requestKey: '+key+'),')
  }
}
const swift=String.raw`// Generated with node apps/ios/tools/client.mjs from docs/api/ios-v1.yaml.
import Foundation

enum MobileAPI {
    private struct Rule {
        let session: Bool
        let payload: Bool
        let requestKey: Bool
    }
    private static let routes = [
${routes.sort().join("\n")}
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
              let url = URL(string: ServiceTarget.origin + "${base.pathname}/" + path),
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
`
if (process.argv.includes('--pruefen')) {
  if (readFileSync(target,'utf8')!==swift) throw new Error('Bitte den iPhone-Client mit node apps/ios/tools/client.mjs neu erzeugen.')
} else writeFileSync(target,swift)
