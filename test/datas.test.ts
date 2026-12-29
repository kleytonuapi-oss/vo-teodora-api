import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fimDoDia, hoje, inicioDoDia } from '../src/lib/datas.js'

test('o dia segue o horário do Piauí', () => {
  assert.equal(hoje(new Date('2026-12-30T02:59:00Z')), '2026-12-29')
  assert.equal(hoje(new Date('2026-12-30T03:00:00Z')), '2026-12-30')
  assert.equal(inicioDoDia('2026-12-29').toISOString(), '2026-12-29T03:00:00.000Z')
  assert.equal(fimDoDia('2026-12-31').toISOString(), '2027-01-01T03:00:00.000Z')
})
