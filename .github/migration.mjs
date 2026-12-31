import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {appendFileSync, existsSync, readFileSync, writeFileSync} from 'node:fs'

const folder = 'apps/staging/migrations/'
const check = 'Programm, Datenbank und Browser'
// Invisible characters could make the preview show something different from what the database
// runs.
const invisible = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/

const git = (...args) => execFileSync('git', args, {encoding: 'utf8', maxBuffer: 8 * 1024 * 1024})

export function details(state, migrations) {
  if (!/^[0-9a-f]{40}$/.test(state ?? '')) throw new Error('Den Commit mit allen 40 Zeichen angeben.')
  const names = (migrations ?? '').split(',')
  if (!names.every(name => /^\d{3}_[a-z0-9_]+\.sql$/.test(name)) || names.some((name, i) => i && names[i - 1] >= name)) {
    throw new Error('Die Dateinamen in Reihenfolge und nur mit Komma getrennt angeben.')
  }
  return names
}

export function checked(runs) {
  return runs.some(run => run.name === check && run.app?.slug === 'github-actions' &&
    run.status === 'completed' && run.conclusion === 'success')
}

// Only the SQL of the named files comes from the given commit. The tool with
// database access always comes from main.
export function read(state, name, call = git) {
  const path = folder + name
  if (!/^100644 blob /.test(call('ls-tree', state, '--', path))) throw new Error(name + ' fehlt im angegebenen Commit.')
  const sql = call('show', state + ':' + path)
  if (invisible.test(sql)) throw new Error(name + ' enthält unsichtbare Zeichen.')
  return sql
}

export function preview(state, files) {
  const text = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  return ['## Migrationen für die gemeinsame Datenbank', '',
    'Stand `' + state + '`. Erst nach der Freigabe erhält der nächste Schritt den Datenbankzugang.', '',
    ...files.flatMap(({name, sql}) => ['### ' + name, '',
      'SHA-256 `' + createHash('sha256').update(sql).digest('hex') + '`', '', '<pre>' + text(sql) + '</pre>', ''])].join('\n')
}

function start() {
  const {STAND: state, MIGRATIONEN: list, GITHUB_REPOSITORY: project} = process.env
  const names = details(state, list)
  // Branches from other people's copies of the repository are not
  // included here.
  if (!git('branch', '--remotes', '--contains', state).trim()) throw new Error('Der Commit gehört zu keinem Zweig dieses Repositorys.')
  const files = names.map(name => ({name, sql: read(state, name)}))
  for (const {name, sql} of files) {
    if (existsSync(folder + name) && readFileSync(folder + name, 'utf8') !== sql) throw new Error(name + ' weicht von main ab.')
  }
  if (process.argv[2] === '--vorschau') {
    const {check_runs: runs} = JSON.parse(execFileSync('gh', ['api',
      'repos/' + project + '/commits/' + state + '/check-runs?per_page=100'], {encoding: 'utf8', timeout: 20000}))
    if (!checked(runs)) throw new Error('Für diesen Commit fehlt die erfolgreiche Datenbankprüfung.')
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, preview(state, files))
  } else if (process.argv[2] === '--uebernehmen') {
    for (const {name, sql} of files) writeFileSync(folder + name, sql)
  } else throw new Error('Bitte --vorschau oder --uebernehmen angeben.')
  console.log('Geprüft', names.join(', '))
}

if (import.meta.main) start()
