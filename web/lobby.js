// Brings the lobby to life: the screens play, and each cabinet shows how far you got.

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

// A screen only plays while it is on the page, and never for people who asked for less motion.
const watcher = new IntersectionObserver((screens) => {
  for (const { target, isIntersecting } of screens) {
    if (isIntersecting && !calm) target.play().catch(() => {}) // The poster stays if the browser refuses.
    else target.pause()
  }
})
for (const screen of document.querySelectorAll('video')) watcher.observe(screen)

// Each game leaves one line about your progress.
function showProgress() {
  for (const line of document.querySelectorAll('.progress')) {
    let text = null
    try {
      text = localStorage.getItem(`arcade-${line.dataset.game}`)
    } catch {
      // Storage can be blocked. The lobby then says nothing.
    }
    line.hidden = !text
    line.textContent = text ?? ''
  }
}
showProgress()
addEventListener('pageshow', showProgress) // Also when you come back with the browser's own button.
