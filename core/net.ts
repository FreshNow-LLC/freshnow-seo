import { lookup as dnsLookup } from 'node:dns'
import { BlockList, isIP } from 'node:net'
import { Agent, fetch as undiciFetch } from 'undici'
import { CheckError } from './types.ts'
import { VERSION } from './version.ts'

export const USER_AGENT = `freshnow-seo/${VERSION} (+https://github.com/FreshNow-LLC/freshnow-seo)`
const MAX_BYTES = 5_000_000
const TIMEOUT = 15_000

// Addresses that belong to this computer or a private network. Refused unless asked for, so a checked site can't
// use redirects to make this tool read something on your network.
const blocked = new BlockList()
for (const [net, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 4], ['240.0.0.0', 4]] as const) blocked.addSubnet(net, bits)
for (const [net, bits] of [['::', 128], ['::1', 128], ['64:ff9b::', 96], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]] as const) blocked.addSubnet(net, bits, 'ipv6')

export function isPrivateAddress(ip: string): boolean {
  const mapped = ip.toLowerCase().match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)
  if (mapped) return blocked.check(mapped[1])
  if (/^::ffff:/i.test(ip)) return true
  return blocked.check(ip, isIP(ip) === 6 ? 'ipv6' : 'ipv4')
}

export interface Reply { url: string; status: number; location: string | null; type: string; robotsTag: string; body: string; ms: number; bytes: number }
export type Get = (url: string) => Promise<Reply>

export function createGet(allowPrivate = false): Get {
  const agent = new Agent({
    connect: {
      timeout: TIMEOUT,
      // Checked at connection time, so a name can't pass the check and then point somewhere else.
      lookup: (host, opts, cb) => dnsLookup(host, { ...opts, all: true }, (err, list) => {
        if (err) return cb(err, '', 4)
        const ok = allowPrivate ? list : list.filter((a) => !isPrivateAddress(a.address))
        if (!ok.length) return cb(Object.assign(new Error('private address'), { code: 'EPRIVATE' }), '', 4)
        if (opts.all) return (cb as unknown as (e: null, l: typeof ok) => void)(null, ok)
        cb(null, ok[0].address, ok[0].family)
      }),
    },
  })
  return async (url) => {
    const u = new URL(url)
    if (!/^https?:$/.test(u.protocol)) throw new Error('Only http and https addresses can be checked')
    const host = u.hostname.replace(/^\[|\]$/g, '')
    if (!allowPrivate && isIP(host) && isPrivateAddress(host)) throw Object.assign(new Error('private address'), { code: 'EPRIVATE' })
    const t0 = performance.now()
    const res = await undiciFetch(url, {
      dispatcher: agent, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT),
      headers: { 'user-agent': USER_AGENT, accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' },
    })
    const ms = Math.round(performance.now() - t0)
    const type = (res.headers.get('content-type') ?? '').toLowerCase()
    const chunks: Uint8Array[] = []
    let bytes = 0
    if (res.body && (type === '' || /text|xml|html|json/.test(type))) {
      for await (const c of res.body) { chunks.push(c as Uint8Array); bytes += (c as Uint8Array).length; if (bytes > MAX_BYTES) break }
    } else await res.body?.cancel()
    const loc = res.headers.get('location')
    let location: string | null = null
    if (res.status >= 300 && res.status < 400 && loc) try { location = new URL(loc, url).href } catch { /* unusable redirect */ }
    return { url, status: res.status, type, ms, bytes, robotsTag: res.headers.get('x-robots-tag') ?? '', body: Buffer.concat(chunks).toString('utf8'), location }
  }
}

export function explain(err: unknown, host: string): CheckError {
  const e = err as { code?: string; name?: string; cause?: { code?: string } }
  const code = e.cause?.code ?? e.code ?? e.name ?? ''
  if (code === 'EPRIVATE') return new CheckError(`${host} is on a private network`, 'To check a site on your own computer or network, start the tool with ALLOW_PRIVATE=1.')
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return new CheckError(`No website found at ${host}`, 'Check the spelling. If the domain is new, its DNS may still be updating.')
  if (/TIMEOUT|Timeout/.test(code)) return new CheckError(`${host} took too long to answer`, 'Open the site in your browser. If it loads there, try again in a minute.')
  if (/CERT|SSL|TLS|ALTNAME/.test(code)) return new CheckError(`${host} has a security certificate problem`, 'Visitors see a warning and search engines may stay away. Ask your host to renew or reissue the certificate.')
  if (code === 'ECONNREFUSED' || code === 'ECONNRESET') return new CheckError(`${host} refused the connection`, 'The site may be down. Check it in your browser, then ask your host.')
  return new CheckError(`Could not open ${host}`, `Check your internet connection and the address. (${code || (err as Error).message})`)
}
