import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {appendFileSync, readFileSync} from 'node:fs'

const project = 'christianreber/mitte-os'
const expiry = '.github/workflows/pruefen.yml'
const required = [
  'Programm, Datenbank und Browser',
  ...['macos-15', 'macos-15-intel'].map(system => 'Mac-App mit dem nächsten Web und Dienst (' + system + ')'),
  ...['windows-2025', 'windows-11-arm'].map(system => 'Windows-App und Installation auf ' + system)
]
const testService = 'Testversion veröffentlichen und vergleichen'

// Only known paths shorten the check. No exceptions for new areas.
const small = [
  /^(?:README|AGENTS|CONTRIBUTING|docs\/[a-z-]+)\.md$/,
  /^apps\/[a-z]+\/README\.md$/,
  /^apps\/web\/(?:selection|commands|posts|icons|documentation|shared|base|release-planning|start|events|references)\.css$/,
  /^apps\/web\/media\/(?:favicon\.png|logo\.webp)$/,
  /^tests\/browser\.mjs$/
]
const defaults = [
  /^apps\/web\/(?:work|selection|edit|commands|posts|icons|documentation|inputs|feedback|shared|read-state|navigation|release-planning|events|references)\.js$/,
  /^apps\/mcp\/(?:darstellung|read|write)\.mjs$/,
  /^apps\/staging\/(?:inbox|recap|time-labels)\.mjs$/,
  /^tests\/(?:dialog|community|navigation\.test|comments\.test|mcp\.test|mcp\.staging|mcp-browser|roadmap-preview|events-browser)\.mjs$/
]

export function scope(files) {
  let level = 'klein'
  if (!files.length) return 'voll'
  for (const file of files) {
    if (small.some(pattern => pattern.test(file))) continue
    if (!defaults.some(pattern => pattern.test(file))) return 'voll'
    level = 'standard'
  }
  return level
}

const git = (...args) => execFileSync('git', args, {encoding: 'utf8'}).trimEnd()

export function proof(event, ref, data, parent, state) {
  const pr = data.pull_request
  const [base, source] = parent
  if (parent.length !== 2 || !base || !source) return
  if (event === 'pull_request') {
    if (pr?.base.ref !== 'main' || pr.head.ref !== 'staging' || pr.head.repo?.full_name !== project ||
        pr.base.sha !== base || pr.head.sha !== source) return
  } else if (event !== 'push' || data.before !== base || data.forced) return
  if (event === 'push' && ref === 'refs/heads/staging') {
    return {quelle: source, art: 'pull_request', beleg: 'Prüfvorschlag ' + base + ' ' + state}
  }
  if (event === 'pull_request' || ref === 'refs/heads/main') {
    return {quelle: source, art: 'push', beleg: 'Testzweig ' + state}
  }
}

function github(path) {
  return JSON.parse(execFileSync('gh', ['api', 'repos/' + project + '/actions/' + path],
    {encoding: 'utf8', timeout: 12000, stdio: ['ignore', 'pipe', 'ignore']}))
}

// The ID refers to the merge that was actually checked, including the website,
// the check instructions, and the desktop versions available at that time.
export async function confirmed({quelle: source, art: kind, beleg: receipt}, retrieve = github) {
  const reply = await retrieve('workflows/pruefen.yml/runs?event=' + kind + '&head_sha=' + source + '&per_page=1')
  const run = reply.workflow_runs[0]
  const age = Date.now() - Date.parse(run?.created_at)
  if (run?.event !== kind || run.path !== expiry || run.head_sha !== source ||
      run.head_repository?.full_name !== project || run.status !== 'completed' || run.conclusion !== 'success' ||
      !(age >= 0 && age < 24 * 3600000) || (kind === 'push' && run.head_branch !== 'staging') ||
      (kind === 'workflow_dispatch' && run.head_branch !== 'main')) return
  const {jobs} = await retrieve('runs/' + run.id + '/jobs?filter=latest')
  const successful = name => jobs.some(job => job.name === name && job.conclusion === 'success')
  const certificate = jobs.find(job => job.name === 'Prüfumfang bestimmen' && job.conclusion === 'success')
  if (required.every(successful) && (kind !== 'push' || successful(testService)) &&
      certificate?.steps.some(step => step.name === receipt && step.conclusion === 'success')) return run.id
}

async function approval(state) {
  const source = git('rev-parse', 'HEAD')
  const run = await confirmed({quelle: source, art: 'workflow_dispatch', beleg: 'Freigabe ' + state})
  const main = execFileSync('gh', ['api', 'repos/' + project + '/git/ref/heads/main', '--jq', '.object.sha'],
    {encoding: 'utf8', timeout: 12000}).trim()
  if (!run || main !== source || git('status', '--porcelain', '--untracked-files=no')) {
    throw new Error('Der saubere Stand von main braucht eine aktuelle vollständige Freigabeprüfung.')
  }
  console.log('Vollständig geprüft auf https://github.com/' + project + '/actions/runs/' + run)
}

async function plan() {
  const {GITHUB_EVENT_NAME: event, GITHUB_REF: ref, GITHUB_EVENT_PATH: path} = process.env
  const tree = git('rev-parse', 'HEAD^{tree}')
  const markers = git('for-each-ref', '--format=%(refname) %(objectname)', 'refs/tags/mac-v*', 'refs/tags/windows-v*')
  const state = tree + ' ' + createHash('sha256').update(markers).digest('hex')
  if (process.argv[2] === '--freigabe') return approval(state)
  const data = JSON.parse(readFileSync(path))
  const base = data.pull_request?.base.sha ?? data.before
  let level = 'voll'
  let run
  const normal = event === 'pull_request' || (event === 'push' && ['refs/heads/staging', 'refs/heads/main'].includes(ref))
  if (normal && /^[0-9a-f]{40}$/.test(base) && !data.forced && !data.created) {
    try {
      git('merge-base', '--is-ancestor', base, 'HEAD')
      const paths = git('diff', '--name-only', '--no-renames', '-z', base, 'HEAD', '--')
      level = scope(paths.split('\0').filter(Boolean))
      const parent = git('show', '-s', '--format=%P', 'HEAD').split(' ')
      const target = proof(event, ref, data, parent, level + ' ' + state)
      if (target && process.env.GITHUB_REPOSITORY === project &&
          (target.art !== 'push' || (git('rev-parse', 'origin/staging') === target.quelle &&
            git('rev-parse', target.quelle + '^{tree}') === tree))) {
        run = await confirmed(target)
      }
    } catch {
      console.log('Kein verlässlicher Vergleich möglich. Alle Tests laufen erneut.')
      level = 'voll'
    }
  }
  const plan = run ? 'uebernahme' : level
  const notice = run ? 'Identischer Stand aus https://github.com/' + project + '/actions/runs/' + run : 'Prüfumfang ' + plan
  console.log(notice)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, notice + '\n')
  appendFileSync(process.env.GITHUB_OUTPUT, 'plan=' + plan + '\nstufe=' + level + '\nstand=' + state + '\nlauf=' + (run ?? '') + '\n')
}

if (import.meta.main) await plan()
