// Eigenes kleines Git-Depot je lokaler Mitgliedschaft. Es hat weder
// ein Remote noch eine Verbindung zum Git-Index des geöffneten Projekts.
import {mkdirSync,mkdtempSync,renameSync,existsSync,readFileSync,writeFileSync,lstatSync,realpathSync} from 'node:fs'
import {join,basename} from 'node:path'
import {execFileSync} from 'node:child_process'
import {basis,original,hash} from '../quellen.mjs'
import {pruefe,Hinweis} from '../modelle.mjs'

const umgebung={PATH:'/usr/bin:/bin:/opt/homebrew/bin:/usr/local/bin',GIT_CONFIG_NOSYSTEM:'1',
  GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0',LANG:'C'}
function git(cwd,...args) {
  try {
    return execFileSync('git',['-c','core.hooksPath=/dev/null','-c','commit.gpgSign=false',...args],{
      cwd,env:umgebung,stdio:['ignore','pipe','ignore'],timeout:10000,encoding:'utf8'}).trim()
  } catch {throw new Hinweis('Die getrennte Git-Arbeitskopie ist nicht verfügbar.',503)}
}

function kontrollieren(pfad,quellen) {
  const wurzel=realpathSync(pfad)
  pruefe(!lstatSync(pfad).isSymbolicLink(),'Unerwarteter Arbeitsordner.')
  for(const [name,inhalt] of Object.entries(quellen)) {
    const datei=join(wurzel,'apps/web',name)
    pruefe(realpathSync(datei)===datei && lstatSync(datei).isFile() && readFileSync(datei,'utf8')===inhalt,
      'Die Arbeitskopie wurde außerhalb von MITTE geändert. Sie bleibt unangetastet.',409)
  }
  return wurzel
}

export function arbeitskopie(ordner,neu=original) {
  const stamm=join(ordner,'arbeit',basis.slice(0,16))
  const depot=join(stamm,'basis')
  mkdirSync(stamm,{recursive:true,mode:0o700})
  const merkmal=join(stamm,hash(JSON.stringify(neu))+'.stand')
  if(existsSync(merkmal)) {
    const name=readFileSync(merkmal,'utf8')
    pruefe(/^fassung-[a-zA-Z0-9]+$/.test(name),'Ungültige Arbeitskopie.')
    return kontrollieren(join(stamm,name),neu)
  }
  if(!existsSync(depot)) {
    const neu=mkdtempSync(join(stamm,'aufbau-'))
    mkdirSync(join(neu,'apps/web'),{recursive:true,mode:0o700})
    for(const [n,inhalt] of Object.entries(original))
      writeFileSync(join(neu,'apps/web',n),inhalt,{flag:'wx',mode:0o600})
    git(neu,'init','--quiet','--initial-branch=ausgang')
    git(neu,'add','--','apps/web')
    git(neu,'-c','user.name=Mitte Lokal','-c','user.email=mitte@lokal.invalid','commit','--quiet','-m','Ausgangsstand der Oberfläche')
    renameSync(neu,depot)
  }
  kontrollieren(depot,original)
  // Nach einem abgebrochenen Aufbau wird niemals eine halb beschriebene
  // Arbeitskopie weiterverwendet. Git behält seinen ursprünglichen Pfad.
  const ort=mkdtempSync(join(stamm,'fassung-'))
  git(depot,'worktree','add','--quiet','--detach',ort,'HEAD')
  kontrollieren(ort,original)
  for(const name of Object.keys(original)) if(original[name]!==neu[name])
    writeFileSync(join(ort,'apps/web',name),neu[name])
  const fertig=kontrollieren(ort,neu)
  const marker=ort+'.bereit'
  writeFileSync(marker,basename(ort),{flag:'wx',mode:0o600})
  renameSync(marker,merkmal)
  return fertig
}
