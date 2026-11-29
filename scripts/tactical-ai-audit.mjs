import * as basketball from '../src/basketball.ts'
import * as soccer from '../src/soccer.ts'
import * as hockey from '../src/hockey.ts'
import * as football from '../src/football.ts'
import { planTurn as hoops, planTurnV2 as hoopsPrevious } from '../src/opponent.ts'
import { planTurn as pitch, planTurnV2 as pitchPrevious } from '../src/soccer-opponent.ts'
import { planTurn as rink, planTurnV1 as rinkPrevious } from '../src/hockey-opponent.ts'
import { planTurn as field, planTurnV1 as fieldPrevious } from '../src/football-opponent.ts'

const count = Number(process.argv[2] ?? 64)
if (!Number.isSafeInteger(count) || count < 1) throw new Error('Supply a positive match count.')

const sports = {
  basketball: { engine: basketball, plan: hoops, prior: hoopsPrevious, signatures: { '0-2': 'relay' } },
  soccer: { engine: soccer, plan: pitch, prior: pitchPrevious, signatures: { '0-7': 'relay' } },
  hockey: { engine: hockey, plan: rink, prior: rinkPrevious, signatures: {
    '0-0': 'walk-point', '0-1': 'crash-crease', '0-2': 'seal-boards',
  } },
  football: { engine: football, plan: field, prior: fieldPrevious, signatures: {
    '0-o-0': 'alert-pass', '0-o-1': 'cutback-run', '0-o-10': 'chip-release',
  } },
}
const tracked = ['catch-shoot', 'roll-screen', 'switch-field', 'relay', 'wall-outlet', 'walk-point', 'crash-crease', 'seal-boards',
  'play-action', 'chip-release', 'cutback-run', 'alert-pass']

function basketballRelayStart(seed) {
  const match = basketball.createMatch(seed)
  const positions = { '0-0': [20, 41], '0-1': [18.4, 16.7], '0-2': [42.5, 18.8],
    '0-3': [36.9, 6.3], '1-2': [33.7, 7.7], '1-3': [39.5, 2] }
  for (const [id, [x, y]] of Object.entries(positions)) basketball.athleteById(match, id).position = { x, y }
  basketball.athleteById(match, '0-2').passing = 12
  return match
}

function compare(sport, { engine, plan, prior, signatures }, scenario, opening) {
  const variants = {}
  for (const [tag, chosen] of [['previous', prior], ['current', plan]]) {
    const picked = Object.fromEntries(tracked.map(key => [key, 0]))
    const made = {}
    let wins = 0
    let points = 0
    for (let index = 0; index < count; index++) {
      const seed = 80201 + index * 65537
      const breakout = sport === 'hockey' && index % 4 === 0
      let match = opening ? opening(seed) : breakout ? { ...hockey.createBreakoutPractice(), seed, randomState: seed }
        : sport === 'soccer' ? soccer.createMatch(seed, 0, 3, 'press') : engine.createMatch(seed)
      while (!engine.finished(match)) {
        for (const player of match.athletes) if (signatures[player.id]) player.signature = signatures[player.id]
        const own = chosen(match, 0, sport === 'football' ? 'pressure' : undefined)
        const away = prior(match, 1)
        for (const order of own) if (Object.hasOwn(picked, order.kind)) picked[order.kind]++
        const resolved = engine.resolveTurn(match, [own, away])
        for (const { outcome: event } of resolved.events) {
          if (!event || event.actor.team !== 0) continue
          const action = event.type === 'delivery' && event.completed ? event.action : event.type === 'shot' && event.scored ? event.source : undefined
          if (action && tracked.includes(action)) made[action] = (made[action] ?? 0) + 1
        }
        match = resolved.match
      }
      wins += Number(match.score[0] > match.score[1])
      points += match.score[0]
    }
    variants[tag] = { matches: count, wins, points, orders: Object.fromEntries(Object.entries(picked).filter(([, n]) => n)), made }
  }
  return { sport, ...(scenario ? { scenario } : {}), ...variants }
}

const summary = Object.entries(sports).map(([sport, settings]) => compare(sport, settings))
summary.push(compare('basketball', { ...sports.basketball, signatures: {} }, 'screen opening',
  seed => ({ ...basketball.createPickAndRollPractice(), seed, randomState: seed })))
summary.push(compare('basketball', sports.basketball, 'lone relay opening', basketballRelayStart))
console.log(JSON.stringify(summary, null, 2))
