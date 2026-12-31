// Without external dependencies. The contract uses the JSON notation of YAML 1.2.
import {readFileSync,writeFileSync} from 'node:fs'

const source=new URL('../../../docs/api/ios-v1.yaml',import.meta.url)
const target=new URL('../Mitte/MobilAPI.swift',import.meta.url)
const contract=JSON.parse(readFileSync(source,'utf8'))
const base=new URL(contract.servers[0].url)
const routen=[]
for (const [path,methods] of Object.entries(contract.paths)) {
  for (const [method,operation] of Object.entries(methods)) {
    const session=(operation.security??contract.security).length>0
    const key=operation.parameters.some(p=>p.$ref==='#/components/parameters/Vorgang')
    const name=method.toUpperCase()+' '+path.slice(1)
    if (!/^(GET|POST|PUT) [a-z0-9/{}-]+$/.test(name)) throw new Error(name)
    routen.push('        "'+name+'": Regel(sitzung: '+session+', daten: '+!!operation.requestBody+', schluessel: '+key+'),')
  }
}
const swift=String.raw`// Generated with node apps/ios/tools/client.mjs from docs/api/ios-v1.yaml.
import Foundation

enum MobilAPI {
    private struct Regel {
        let sitzung: Bool
        let daten: Bool
        let schluessel: Bool
    }
    private static let routen = [
${routen.sort().join("\n")}
    ]

    static func anfrage(_ pfad: String, methode: String, build: Int, daten: JSON?,
                        token: String?, schluessel: String?) throws -> URLRequest {
        let fehler = DienstFehler(status: 400)
        let weg = String(pfad.prefix { $0 != "?" })
        let muster = weg.components(separatedBy: "/").map { teil -> String in
            if weg.hasPrefix("media/"), teil.range(of: "^[a-f0-9]{16}$", options: .regularExpression) != nil { return "{id}" }
            if !weg.hasPrefix("media/"), UUID(uuidString: teil) != nil, teil == teil.lowercased() { return "{id}" }
            return teil
        }.joined(separator: "/")
        guard build > 0, !pfad.contains("#"), !weg.contains("{"),
              let regel = routen[methode + " " + muster],
              regel.sitzung == (token != nil), regel.daten == (daten != nil),
              let url = URL(string: Dienstziel.ursprung + "${base.pathname}/" + pfad),
              url.host == Dienstziel.host else { throw fehler }
        var anfrage = URLRequest(url: url)
        anfrage.httpMethod = methode
        anfrage.httpShouldHandleCookies = false
        anfrage.setValue(String(build), forHTTPHeaderField: "X-Mitte-Build")
        if let token {
            guard !token.isEmpty, !token.contains(where: { $0.isWhitespace }) else { throw fehler }
            anfrage.setValue("Bearer " + token, forHTTPHeaderField: "Authorization")
        }
        if regel.schluessel {
            guard let id = schluessel, UUID(uuidString: id) != nil else { throw fehler }
            anfrage.setValue(id.lowercased(), forHTTPHeaderField: "Idempotency-Key")
        }
        if let daten {
            anfrage.setValue("application/json", forHTTPHeaderField: "Content-Type")
            let encoder = JSONEncoder()
            encoder.outputFormatting = .sortedKeys
            anfrage.httpBody = try encoder.encode(daten)
        }
        return anfrage
    }
}
`
if (process.argv.includes('--pruefen')) {
  if (readFileSync(target,'utf8')!==swift) throw new Error('Bitte den iPhone-Client mit node apps/ios/tools/client.mjs neu erzeugen.')
} else writeFileSync(target,swift)
