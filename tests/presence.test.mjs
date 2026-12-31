import test from 'node:test'
import assert from 'node:assert/strict'
import { anwesenheit } from '../apps/api/anwesenheit.mjs'

test('Nur Aktivität verlängert die Sichtbarkeit, mehrere Fenster teilen sich einen Eintrag',t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const online=anwesenheit()
  online.melden(1)
  online.melden(2)
  t.mock.timers.tick(299999)
  online.melden(1)
  assert.deepEqual(online.liste(),[1,2])
  t.mock.timers.tick(1)
  assert.deepEqual(online.liste(),[1])
  t.mock.timers.tick(299999)
  assert.deepEqual(online.liste(),[])
})
