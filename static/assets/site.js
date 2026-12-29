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
if (video) {
  const chapters = all('.chapter')
  const captions = all('.cue')
  const failure = document.querySelector('.failure')
  let target = null
  let lastChapter, lastCue
  const mark = (items, old) => {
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
    lastChapter = mark(chapters,lastChapter)
    lastCue = mark(captions,lastCue)
  }
  function jump() {
    if (target !== null && video.readyState >= 1) {
      video.currentTime = Math.min(target, video.duration)
      target = null
      update()
    }
  }
  for(const b of [...chapters,...captions]) b.addEventListener('click', () => {
    target = Number(b.dataset.sec)
    if (video.error) video.load()
    jump()
    video.play().catch(err => {
      if (err.name !== 'AbortError') failure.hidden = false
    })
    if (video.getBoundingClientRect().top < -20) video.scrollIntoView({block:'center'})
  })
  video.addEventListener('loadedmetadata', jump)
  video.addEventListener('timeupdate', update)
  video.addEventListener('error', () => {failure.hidden=false})
  video.addEventListener('playing', () => {failure.hidden=true})
  update()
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
const links = all('.toc a[href^="#"]')
if (links.length) {
  const sections=links.map(a => document.querySelector(a.hash))
  function activeSection() {
    const nearBottom = window.scrollY + innerHeight >= document.documentElement.scrollHeight - 12
    const i = nearBottom ? links.length - 1 : Math.max(0,sections.findLastIndex(h => h.getBoundingClientRect().top<115))
    links.forEach((a,n)=>a.classList.toggle('active', i===n))
  }
  window.addEventListener('scroll',activeSection,{passive:true})
  activeSection()
}
