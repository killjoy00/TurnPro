import { initialIdentity, intrinsicRatings, type AthleteIdentity } from './athlete-profile.ts'
import { ATHLETIC_TRAITS } from './athletics.ts'
import { baseSkill, profile, type Specialty } from './club.ts'
import { drawClubCrest } from './club-crests.ts'
import { drawAthletePortrait } from './athlete-identity.ts'
import { SPORTS, type Sport } from './league.ts'
import type { Profile } from './prospects.ts'
import { DRILLS, PROSPECT_TECHNICAL_RANK } from './progression.ts'

export const CLUB_SECTIONS = {
  overview: 'Overview', squad: 'Squad', athlete: 'Athlete', training: 'Training', recruitment: 'Recruitment', schedule: 'Schedule', preseason: 'Preseason',
} as const
export type ClubSection = keyof typeof CLUB_SECTIONS

export function clubNavigation(selected: ClubSection) {
  return `<nav class="career-nav" aria-label="Club sections" data-controller-row>
    ${Object.entries(CLUB_SECTIONS).filter(([id]) => id !== 'preseason').map(([id, name]) => `<button type="button" data-club-section="${id}" aria-controls="club-view-${id}"
      ${id === selected ? 'aria-current="page"' : ''}>${name}</button>`).join('')}
  </nav>`
}

export function aptitudeDetail(identity: AthleteIdentity, sport: Sport) {
  const { label, ...ratings } = intrinsicRatings(identity, sport)
  return Object.entries(ratings).filter(([, value]) => value !== 0)
    .map(([attribute, value]) => `${value > 0 ? '+' + value : '−' + -value} ${attribute}`).join(' · ') || 'Even technical ratings'
}

export function scoutCards(pool: readonly Profile[], names: Record<Sport, string>, active: readonly Sport[], editable: boolean, review = false) {
  return pool.map(entry => {
    const identity = initialIdentity(entry)
    const best = Math.max(...active.map(sport => baseSkill(entry, sport)))
    return `<div class="scout-card"><header><canvas data-club-portrait="${entry.id}" aria-hidden="true"></canvas>
      <div><h4>${entry.name}</h4><p>${entry.specialty}${entry.keeper ? ' · Goalkeeper' : ''}</p></div></header>
      <p class="scout-traits">${ATHLETIC_TRAITS[entry.naturalTrait].name} · Awareness ${entry.awareness}</p>
      <dl class="scout-skills" aria-label="Starting sport skill">${SPORTS.map(sport => {
        const skill = baseSkill(entry, sport)
        const bestFit = active.length > 1 && active.includes(sport) && skill === best
        return `<div${bestFit ? ' class="scout-fit"' : ''}><dt>${names[sport]}</dt><dd>${skill}<small title="${aptitudeDetail(identity, sport)}">${intrinsicRatings(identity, sport).label}</small>${bestFit ? '<small>Best fit</small>' : ''}</dd></div>`
      }).join('')}</dl>
      ${entry.potential ? `<p class="scout-potential"><b>${names[entry.potential]} potential</b> · Up to +5 skill through sport XP.</p>`
        : ''}
      <ul class="scout-aptitudes" aria-label="Rank ${PROSPECT_TECHNICAL_RANK} skill potential">${entry.technicalPotential?.map(([sport, skill]) =>
        `<li><b>${DRILLS[sport][skill]}</b><span>${names[sport]} · Rank ${PROSPECT_TECHNICAL_RANK}${active.includes(sport) ? '' : ' · Outside schedule'}</span></li>`).join('') ?? ''}</ul>
      <button type="button" ${review ? 'data-review-signing' : 'data-recruit'}="${entry.id}" ${editable ? '' : 'disabled'}>${review ? 'Review signing' : 'Sign'} ${entry.name}</button></div>`
  }).join('')
}

const jobMarks: Record<Specialty, string> = {
  Playmaker: 'M11 36L26 20L44 31M26 20L29 10M11 36L25 44L44 31',
  Finisher: 'M29 11A18 18 0 1 0 29.1 47A18 18 0 1 0 29 11M29 23A6 6 0 1 0 29.1 35A6 6 0 1 0 29 23',
  Defender: 'M13 15L29 9L45 15V30Q44 40 29 47Q14 40 13 30ZM22 28L27 34L37 22',
  Speedster: 'M11 31H25L20 44L46 21H32L38 10ZM12 20H18M10 40H15',
  Enforcer: 'M12 16H25V23H32V16H46V39H32V32H25V39H12ZM23 27H35',
  Tactician: 'M13 15H45V43H13ZM13 29H45M29 15V43M19 34L25 24L37 21',
}

export function paintClubHub(root: HTMLElement) {
  for (const crest of root.querySelectorAll<HTMLCanvasElement>('canvas[data-club-crest]:not([data-hub-art])')) {
    if (crest.closest('[hidden]')) continue
    crest.dataset.hubArt = ''
    drawClubCrest(crest, crest.dataset.clubCrest!)
  }
  for (const portrait of root.querySelectorAll<HTMLCanvasElement>('canvas[data-club-portrait]:not([data-hub-art])')) {
    if (portrait.closest('[hidden]')) continue
    portrait.dataset.hubArt = ''
    const info = profile(portrait.dataset.clubPortrait!)
    drawAthletePortrait(portrait, info.name, false, info.id)
  }
  for (const portrait of root.querySelectorAll<HTMLCanvasElement>('canvas[data-rival-portrait]:not([data-hub-art])')) {
    if (portrait.closest('[hidden]')) continue
    portrait.dataset.hubArt = ''
    const { name, rivalPortrait, rival } = portrait.dataset
    drawAthletePortrait(portrait, name!, true, rivalPortrait, rival)
  }
  for (const emblem of root.querySelectorAll<HTMLCanvasElement>('canvas[data-job-mark]:not([data-hub-art])')) {
    if (emblem.closest('[hidden]')) continue
    emblem.dataset.hubArt = ''
    const ctx = emblem.getContext('2d')!
    ctx.lineWidth = 3
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#b9f2df'
    ctx.stroke(new Path2D(jobMarks[emblem.dataset.jobMark as Specialty]))
  }
}
