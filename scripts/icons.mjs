import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
function magick(...args) {
  execFileSync('magick', args)
}
for (const [size, file] of [
  [32, 'favicon-32'],
  [180, 'apple-touch-icon'],
  [192, 'icon-192'],
  [512, 'icon-512'],
])
  magick('brand/mark.svg', '-resize', size + 'x' + size, '-alpha', 'off', 'public/assets/ui/' + file + '.png')
let seed = 57
const rand = () => (seed = Math.imul(16807, seed) >>> 0) / 4294967296
const cuts = []
for (let i = 0; i < 4100; i++) {
  const x = Math.round(rand() * 1592),
    y = Math.round(rand() * 350),
    w = Math.floor(rand() ** 6 * 4)
  cuts.push('rectangle ' + x + ',' + y + ' ' + (x + w) + ',' + (y + Math.floor(w / 2)))
}
for (const [x, y, s] of [
  [335, 0, 1],
  [863, 350, -1],
  [1168, 0, 1],
  [1497, 350, -1],
  [584, 350, -1],
]) {
  cuts.push(
    'polygon ' +
      [
        [0, 0],
        [-68, 82],
        [-39, 77],
        [-99, 163],
        [-17, 61],
        [-48, 68],
        [21, 0],
      ]
        .map(([a, b]) => [x + a * s, y + b * s].join(','))
        .join(' '),
  )
}
magick(
  '-background',
  'none',
  '-fill',
  '#fff9ec',
  '-font',
  resolve('node_modules/@fontsource/anton/files/anton-latin-400-normal.woff'),
  '-pointsize',
  '400',
  'label:CRUMPLED',
  '-trim',
  '+repage',
  '-shear',
  '11x0',
  '-trim',
  '+repage',
  '(',
  '-size',
  '1592x350',
  'xc:none',
  '-fill',
  'black',
  '-draw',
  cuts.join(' '),
  ')',
  '-compose',
  'DstOut',
  '-alpha',
  'on',
  '-composite',
  '-transparent',
  'black',
  '-quality',
  '98',
  'public/assets/ui/logo.webp',
)
