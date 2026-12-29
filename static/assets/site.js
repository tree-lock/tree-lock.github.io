const all = selector => [...document.querySelectorAll(selector)]
const video = document.querySelector('#video')
const welcome = '欢迎来到 TreeZLock'
if (document.querySelector('.home') && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const title = document.title
  for (let i=1; i<=welcome.length; i++) {
    setTimeout(() => { document.title = welcome.slice(0,i) }, i * 100)
  }
  setTimeout(() => { document.title = title }, welcome.length*100 + 2000)
}
for (const button of all('.copy')) {
  button.addEventListener('click', async () => {
    const label = button.querySelector('span')
    const code = button.closest('.snippet').querySelector('code')
    try {
      await navigator.clipboard.writeText(code.textContent)
      label.textContent = '已复制'
    } catch {
      const range = new Range()
      range.selectNodeContents(code)
      const selection=window.getSelection()
      selection.removeAllRanges()
      selection.addRange(range)
      label.textContent='已选中，请复制'
    }
    setTimeout(() => {label.textContent='复制'},1800)
  })
}

const links = all('#sections a')
const lab = document.querySelector('#lab')
if (video) {
  const chapters = all('.chapter')
  const captions = all('.cue')
  const failure = document.querySelector('.failure')
  const chapterToggle = document.querySelector('.chapter-toggle')
  const captionToggle = document.querySelector('.caption-toggle')
  const transcript = document.querySelector('#captions')
  const related = document.querySelector('.read-along')
  const practice = document.querySelector('.try-lab')
  // 正文章节按叙事顺序编排，可以与视频中的先后顺序不同。
  const points = links.filter(a=>a.hasAttribute('data-from')).sort((a,b)=>Number(a.dataset.from)-Number(b.dataset.from))
  let target = null
  let lastChapter, lastCue
  const mark = (items,old) => {
    const item = items.findLast(b => Number(b.dataset.sec) <= video.currentTime + 0.012)
    if (item !== old) {
      old?.classList.remove('current')
      old?.removeAttribute('aria-current')
      item?.classList.add('current')
      item?.setAttribute('aria-current','true')
    }
    return item
  }
  function update() {
    const current = mark(chapters,lastChapter)
    if(current && current!==lastChapter) {
      chapterToggle.querySelector('span').textContent = current.querySelector('span').textContent
      lastChapter=current
    }
    lastCue = mark(captions,lastCue)
    const link=points.findLast(a=>Number(a.dataset.from)<=video.currentTime+0.012) || links[0]
    if(link && related.hash!==link.hash) {
      related.setAttribute('href',link.hash)
      related.querySelector('strong').textContent=link.textContent
    }
    if(practice) practice.hidden=related.hash==='#lab'
  }
  function jump() {
    if (target !== null && video.readyState >= 1) {
      video.currentTime = Math.min(target, video.duration)
      target = null
      update()
    }
  }
  function pauseLab() {
    lab?.dispatchEvent(new Event('lab:pause'))
  }
  function pauseVideo() {
    target = null
    video.pause()
  }
  for(const b of [...chapters,...captions,...all('.sync')]) b.addEventListener('click', () => {
    pauseLab()
    target = Number(b.dataset.sec)
    if (video.error) video.load()
    jump()
    video.play().catch(err => {
      if (err.name !== 'AbortError') failure.hidden = false
    })
    if(b.classList.contains('chapter')) chapterToggle.setAttribute('aria-expanded','false')
    if(b.classList.contains('sync') || video.getBoundingClientRect().top < -20) {
      document.querySelector('#player').scrollIntoView({block:'start'})
      video.focus({preventScroll:true})
    }
  })
  video.addEventListener('loadedmetadata', jump)
  video.addEventListener('timeupdate', update)
  video.addEventListener('error', () => {failure.hidden=false})
  video.addEventListener('play',pauseLab)
  video.addEventListener('playing', () => {failure.hidden=true})
  lab?.addEventListener('lab:interact',pauseVideo)
  for(const a of all('a[href^="#"]')) {
    if(a.hash!=='#player') a.addEventListener('click', pauseVideo)
    else a.addEventListener('click',pauseLab)
  }
  captionToggle.addEventListener('click', () => {
    transcript.hidden=!transcript.hidden
    captionToggle.setAttribute('aria-expanded',String(!transcript.hidden))
    if(!transcript.hidden && lastCue) transcript.scrollTop=lastCue.offsetTop-transcript.offsetTop-44
  })
  chapterToggle.addEventListener('click', () => {
    chapterToggle.setAttribute('aria-expanded',String(chapterToggle.getAttribute('aria-expanded')!=='true'))
  })
  update()
}
if (links.length) {
  const sections=links.map(a => document.querySelector(a.hash))
  const menu=document.querySelector('.toc-toggle')
  const close=()=>menu.setAttribute('aria-expanded','false')
  menu.addEventListener('click',()=>{
    menu.setAttribute('aria-expanded',String(menu.getAttribute('aria-expanded')!=='true'))
  })
  document.querySelector('.toc').addEventListener('click',e=>{
    if(e.target.closest('a')) close()
  })
  document.addEventListener('click',e=>{
    if(!e.target.closest('.toc')) close()
  })
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape' && menu.getAttribute('aria-expanded')==='true') {
      close()
      menu.focus()
    }
  })
  function activeSection() {
    const nearBottom=window.scrollY+innerHeight >= document.documentElement.scrollHeight-12
    const i=nearBottom ? links.length-1 : Math.max(0,sections.findLastIndex(h=>h.getBoundingClientRect().top<115))
    links.forEach((a,n)=>{
      if(a.classList.contains('active')===(n===i)) return
      a.classList.toggle('active', i===n)
      if(i===n) a.setAttribute('aria-current','location')
      else a.removeAttribute('aria-current')
    })
  }
  window.addEventListener('scroll',activeSection,{passive:true})
  window.addEventListener('resize',activeSection)
  activeSection()
}
