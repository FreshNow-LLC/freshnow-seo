import { createGlobalTheme, globalStyle } from '@vanilla-extract/css'

// Colors come from the road: guide-sign green, asphalt, road paint, and the warning colors drivers already know.
export const t = createGlobalTheme(':root', {
  color: {
    sky: '#d5e6ec', ground: '#f6f8f7', paper: '#ffffff', sign: '#0b6b46', signDeep: '#07523a', asphalt: '#3a4045', paint: '#f4f6f5',
    ink: '#16231d', soft: '#51605a', line: '#d3dbd7', stop: '#b8261b', barrier: '#e06a1f', caution: '#f2bd1d', service: '#1f5d9e',
  },
  font: { body: "'Overpass Variable', 'Highway Gothic', system-ui, sans-serif" },
  size: { s: '0.9375rem', m: '1.0625rem', l: '1.25rem', xl: '1.625rem', sign: 'clamp(1.75rem, 1.1rem + 2.9vw, 3.25rem)' },
  space: { xs: '0.375rem', s: '0.75rem', m: '1.25rem', l: '2rem', xl: '3.5rem' },
})

export const wide = 'screen and (min-width: 48rem)'
export const calm = '(prefers-reduced-motion: reduce)'

globalStyle('*, *::before, *::after', { boxSizing: 'border-box' })
globalStyle('html', { colorScheme: 'light', background: t.color.ground })
globalStyle('body', { margin: 0, fontFamily: t.font.body, fontSize: t.size.m, lineHeight: 1.55, color: t.color.ink, WebkitFontSmoothing: 'antialiased' })
globalStyle('h1, h2, h3, p, ul, ol, dl, dd', { margin: 0, padding: 0 })
globalStyle('ul, ol', { listStyle: 'none' })
globalStyle('button, input', { font: 'inherit', color: 'inherit' })
globalStyle('a', { color: t.color.service, textUnderlineOffset: '0.2em' })
globalStyle(':focus-visible', { outline: `3px solid ${t.color.caution}`, outlineOffset: '3px', boxShadow: `0 0 0 3px ${t.color.ink}` })
