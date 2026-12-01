// Fond derrière le verre (Glisse) : ciel du soir sur le lac, flouté. Clair et sombre.
import { writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { Resvg } from '@resvg/resvg-js'

const W = 780
const H = 1690
const themes = {
  light: { base: '#dfe9f5', blobs: [['#8ec5ff', 120, 260, 420], ['#ffc9a3', 640, 520, 380], ['#9fe3d0', 180, 1050, 440], ['#c7b8ff', 660, 1400, 400]] },
  dark: { base: '#05070d', blobs: [['#123a7a', 120, 260, 440], ['#7a3a1a', 650, 560, 360], ['#0d5a52', 160, 1080, 440], ['#3b2a7a', 660, 1420, 420]] },
}
for (const [name, t] of Object.entries(themes)) {
  const blobs = t.blobs.map(([c, x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><filter id="b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="140"/></filter><rect width="100%" height="100%" fill="${t.base}"/><g filter="url(#b)">${blobs}</g></svg>`
  const png = new URL(`../public/backdrop-${name}.png`, import.meta.url).pathname
  writeFileSync(png, new Resvg(svg).render().asPng())
  const jpg = png.replace('.png', '.jpg')
  execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '80', png, '--out', jpg])
  execFileSync('rm', [png])
  console.log(jpg)
}
