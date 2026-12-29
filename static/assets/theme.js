(() => {
  const html = document.documentElement
  const media = matchMedia('(prefers-color-scheme: dark)')
  const modes = ['auto', 'light', 'dark']
  const names = ['跟随系统', '浅色', '深色']
  let mode = 'auto'
  try {
    const stored = localStorage.getItem('theme')
    if (modes.includes(stored)) mode = stored
  } catch {}
  function sync() {
    html.dataset.mode = mode
    const dark = mode === 'dark' || (mode === 'auto' && media.matches)
    html.classList.toggle('dark', dark)
    html.style.colorScheme = dark ? 'dark' : 'light'
    const control = document.querySelector('.theme')
    if (!control) return
    const i = modes.indexOf(mode)
    const label = '当前主题为' + names[i] + '，点击切换为' + names[(i + 1) % 3]
    control.hidden = false
    control.title = label
    control.setAttribute('aria-label', label)
  }
  sync()
  media.addEventListener('change', sync)
  window.addEventListener('storage', event => {
    if (event.key === 'theme') {
      mode = modes.includes(event.newValue) ? event.newValue : 'auto'
      sync()
    }
  })
  document.addEventListener('DOMContentLoaded', () => {
    const control = document.querySelector('.theme')
    control?.addEventListener('click', () => {
      mode = modes[(modes.indexOf(mode) + 1) % 3]
      try { localStorage.setItem('theme', mode) } catch {}
      sync()
    })
    sync()
  })
})()
