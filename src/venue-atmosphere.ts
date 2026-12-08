import { drawClubCrest } from './club-crests.ts'
import { drawAuthoredPortrait } from './authored-athletes.ts'
import { paintCrowdReaction, paintVenueIdle, type CrowdReaction } from './venue-art.ts'
import { VENUES } from './venue-profiles.ts'
import type { Sport, Team } from './league.ts'
import type { AthleteSnapshot } from './match.ts'

type View = { sport:Sport;host:Team;width:number;height:number;enabled:boolean }
type Sequence = {
  kind: 'intro' | 'interval' | 'final'
  tag: string
  title: string
  detail: string
  teams: readonly [string, string]
  score?: readonly [number, number]
  cast?: readonly [AthleteSnapshot, AthleteSnapshot]
}

// Pure presentation. No timers advance play, no input is disabled, and no
// additional state is persisted. Any interaction dismisses the sequence card.
export function mountVenueAtmosphere(arena:HTMLElement,surface:HTMLCanvasElement,markers:HTMLElement,
  motion:MediaQueryList,route:AbortSignal,view:()=>View){
  const ambient = document.createElement('canvas')
  ambient.className = 'venue-crowd-reaction'
  ambient.setAttribute('aria-hidden', 'true')
  ambient.hidden = true
  markers.before(ambient)
  const ambientContext = ambient.getContext('2d')!
  let pulse = 0
  function paintIdle() {
    const { enabled, sport, host, width, height } = view()
    const visible = enabled && !document.hidden && !motion.matches && !markers.classList.contains('playing') && !route.aborted
    ambient.hidden = !visible
    if (!visible) {
      delete ambient.dataset.venueAmbient
      return
    }
    if (ambient.width !== surface.width) ambient.width = surface.width
    if (ambient.height !== surface.height) ambient.height = surface.height
    ambientContext.resetTransform()
    ambientContext.clearRect(0, 0, ambient.width, ambient.height)
    ambientContext.setTransform(surface.getContext('2d')!.getTransform())
    paintVenueIdle(ambientContext, width, height, sport, host, pulse++ / 5)
    ambient.dataset.venueAmbient = sport
  }
  const ambientTimer = window.setInterval(paintIdle, 200)
  const canvas=document.createElement('canvas')
  canvas.className='venue-crowd-reaction';canvas.hidden=true
  canvas.setAttribute('aria-hidden','true')
  markers.before(canvas)
  const context=canvas.getContext('2d')!
  const card=document.createElement('div')
  card.className='venue-sequence';card.hidden=true
  arena.append(card)
  let frame=0,timer:number|undefined,removeAbort:(()=>void)|undefined
  function clearReaction(){
    cancelAnimationFrame(frame);frame=0
    removeAbort?.();removeAbort=undefined
    context.resetTransform();context.clearRect(0,0,canvas.width,canvas.height)
    canvas.hidden=true;delete canvas.dataset.venueReaction
    delete canvas.dataset.reactionFrame
  }
  function clearCard(){
    window.clearTimeout(timer);timer=undefined
    if (card.contains(document.activeElement)) {
      const target = document.querySelector<HTMLButtonElement>('#lineup [aria-pressed="true"]')
        ?? document.querySelector<HTMLButtonElement>('#club-nav')
      target?.focus({ preventScroll: true })
    }
    card.hidden=true;card.replaceChildren();delete card.dataset.sequence
  }
  function clear(){clearReaction();clearCard()}
  function react(kind:CrowdReaction,hostFriendly:boolean,signal:AbortSignal,duration=950){
    clearReaction()
    if(!view().enabled||motion.matches||signal.aborted||route.aborted)return
    canvas.width=surface.width;canvas.height=surface.height
    canvas.hidden=false;canvas.dataset.venueReaction=kind
    const cancel=()=>clearReaction()
    signal.addEventListener('abort',cancel,{once:true})
    removeAbort=()=>signal.removeEventListener('abort',cancel)
    const started=performance.now()
    let previous=-1
    const tick=(now:number)=>{
      if(signal.aborted||route.aborted||motion.matches||!view().enabled||now-started>=duration){
        clearReaction();return
      }
      const phase=Math.floor((now-started)/40)
      if(phase!==previous){
        previous=phase
        const {sport,host,width,height}=view()
        context.resetTransform();context.clearRect(0,0,canvas.width,canvas.height)
        context.setTransform(surface.getContext('2d')!.getTransform())
        paintCrowdReaction(context,width,height,sport,host,Math.min(1,(now-started)/duration),kind,hostFriendly)
        canvas.dataset.reactionFrame=String(phase)
      }
      frame=requestAnimationFrame(tick)
    }
    frame=requestAnimationFrame(tick)
  }
  function sequence(data:Sequence,duration=1600){
    clearCard()
    if(!view().enabled||motion.matches||route.aborted)return
    card.dataset.sequence=data.kind
    card.style.setProperty('--sequence-light',VENUES[view().host].light)
    const tag=document.createElement('small');tag.textContent=data.tag
    const title=document.createElement('b');title.textContent=data.title
    const matchup=document.createElement('div');matchup.className='venue-sequence-matchup'
    for(let index=0;index<2;index++){
      if(index===1){
        const score=document.createElement('strong')
        score.textContent=data.score?data.score.join(' – '):'VS'
        matchup.append(score)
      }
      const team=document.createElement('span')
      const crest=document.createElement('canvas');crest.width=44;crest.height=44
      drawClubCrest(crest,data.teams[index])
      const name=document.createElement('span');name.textContent=data.teams[index]
      team.append(crest,name)
      const athlete=data.cast?.[index]
      if (athlete) {
        const portrait = document.createElement('canvas')
        portrait.className = 'venue-sequence-portrait'
        portrait.width = 128
        portrait.height = 128
        portrait.setAttribute('aria-hidden', 'true')
        team.insertBefore(portrait, crest)
        drawAuthoredPortrait(portrait, athlete.name, index === 1, athlete.clubId ?? athlete.rivalId, data.teams[index])
        const role = document.createElement('small')
        role.className = 'venue-sequence-starter'
        role.textContent = `#${athlete.number} ${athlete.name} · ${athlete.role}`
        team.append(role)
      }
      matchup.append(team)
    }
    const detail=document.createElement('small');detail.textContent=data.detail
    const dismiss = document.createElement('button')
    dismiss.type = 'button'
    dismiss.className = 'venue-sequence-dismiss'
    dismiss.setAttribute('aria-label', 'Dismiss broadcast')
    dismiss.textContent = '×'
    dismiss.addEventListener('click', clear, { once: true })
    card.append(tag,title,matchup,detail,dismiss)
    card.hidden=false
    timer=window.setTimeout(clearCard,duration)
  }
  route.addEventListener('abort',()=>{window.clearInterval(ambientTimer);clear();ambient.remove();canvas.remove();card.remove()},{once:true})
  motion.addEventListener('change',()=>{if(motion.matches){clear();paintIdle()}},{signal:route})
  return {react,sequence,clearReaction,clearCard,clear}
}
