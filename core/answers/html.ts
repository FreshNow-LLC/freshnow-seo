import { Marked } from 'marked'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const safe = (href: string) => /^(https?:\/\/|mailto:|\/(?!\/)|#)/i.test(href.trim())

/** Drafts come from an AI that has read other websites, so raw HTML shows as text and only ordinary links work. */
const md = new Marked({
  gfm: true,
  renderer: {
    html: ({ text }) => esc(text),
    link({ href, title, tokens }) { const inner = this.parser.parseInline(tokens); return safe(href) ? `<a href="${esc(href)}"${title ? ` title="${esc(title)}"` : ''}>${inner}</a>` : inner },
    image: ({ href, text }) => (safe(href) ? `<img src="${esc(href)}" alt="${esc(text)}">` : esc(text)),
  },
})
export const toHtml = (markdown: string): string => md.parse(markdown, { async: false })
