import { useState } from 'react'
import { ENGINES, KEYS, plan } from '../../core/answers/engines.ts'
import type { EngineId, KeyId, Project, ProjectState, ToolState } from '../../core/answers/types.ts'
import * as r from '../styles/report.css.ts'
import * as s from '../styles/answers.css.ts'
import { Drawer } from './Drawer.tsx'
import { count } from './parts.tsx'
import { asProblem, send, type Problem } from './useAnswers.ts'

const lines = (v: string) => v.split('\n').map((x) => x.trim()).filter(Boolean)
const FRESH: Project = { domain: '', brand: '', aliases: [], rivals: [], ignored: [], prompts: [], engines: ENGINES.filter((e) => e.id !== 'yandex').map((e) => e.id), country: 'us', publish: null }

function Secret({ id, name, note, get, tool, onTool }: { id: KeyId; name: string; note: string; get?: string; tool: ToolState; onTool: (t: ToolState) => void }) {
  const [value, setValue] = useState('')
  const [problem, setProblem] = useState<Problem | null>(null)
  const save = async (v: string) => { setProblem(null); try { onTool(await send<ToolState>('key', { id, value: v })); setValue('') } catch (e) { setProblem(asProblem(e)) } }
  return (
    <div className={s.field}>
      <div className={s.keyRow}>
        <label className={s.field}><span className={s.label}>{name}{tool.keys[id] && <span className={r.yes}> Connected</span>}</span>
          <input className={s.box} type="password" autoComplete="off" value={value} onChange={(e) => setValue(e.target.value)} placeholder={tool.keys[id] ? 'Paste a new one to replace it' : 'Paste it here'} /></label>
        {value.trim() || !tool.keys[id] ? <button type="button" className={r.button} disabled={!value.trim()} onClick={() => save(value)}>Save</button> : <button type="button" className={r.button} onClick={() => save('')}>Remove</button>}
      </div>
      <span className={s.faint}>{note}{get && <> <a href={get} target="_blank" rel="noreferrer noopener">Get a key</a></>}</span>
      {problem && <span className={s.warn}>{problem.message}. {problem.hint}</span>}
    </div>
  )
}

export function Setup({ project, tool, onTool, onSaved, onClose }: { project: Project | null; tool: ToolState; onTool: (t: ToolState) => void; onSaved: (d: ProjectState) => void; onClose: () => void }) {
  const [p, setP] = useState<Project>(project ?? FRESH)
  const [aliases, setAliases] = useState(p.aliases.join(', '))
  const [rivals, setRivals] = useState(p.rivals.map((x) => (x.domain ? `${x.name}, ${x.domain}` : x.name)).join('\n'))
  const [prompts, setPrompts] = useState(p.prompts.join('\n'))
  const [problem, setProblem] = useState<Problem | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (x: Partial<Project>) => setP({ ...p, ...x })
  const pub = p.publish
  const jobs = plan([...new Set(lines(prompts))], p.engines, tool.keys as never)
  const asks = KEYS.map((k) => ({ name: k.name, n: jobs.filter((j) => j.key === k.id).length })).filter((x) => x.n)

  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setProblem(null)
    try {
      onSaved(await send<ProjectState>('project', { project: { ...p, aliases: aliases.split(','), prompts: lines(prompts), rivals: lines(rivals).map((l) => { const [name, domain] = l.split(',').map((x) => x.trim()); return { name, domain } }) } }))
      onClose()
    } catch (x) { setProblem(asProblem(x)) }
    setBusy(false)
  }
  return (
    <Drawer title="Set up" onClose={onClose}>
      <form className={s.fields} onSubmit={save}>
        <div className={s.pair}>
          <label className={s.field}><span className={s.label}>Your website</span><input className={s.box} required value={p.domain} readOnly={!!project} onChange={(e) => set({ domain: e.target.value })} placeholder="example.com" autoCapitalize="none" spellCheck={false} /></label>
          <label className={s.field}><span className={s.label}>Your business name</span><input className={s.box} required value={p.brand} onChange={(e) => set({ brand: e.target.value })} /></label>
        </div>
        <label className={s.field}><span className={s.label}>Other names for you</span><input className={s.box} value={aliases} onChange={(e) => setAliases(e.target.value)} /><span className={s.faint}>Product names and other spellings, with commas between them.</span></label>
        <label className={s.field}><span className={s.label}>Questions to ask</span><textarea className={s.box} rows={7} value={prompts} onChange={(e) => setPrompts(e.target.value)} placeholder={'What is the best way to…\nWhich … works for a small …?'} /><span className={s.faint}>One on each line, up to 50. Write what a customer asks before they know your name. Keep the wording the same, so scans can be compared.</span></label>
        <label className={s.field}><span className={s.label}>Rivals</span><textarea className={s.box} rows={3} value={rivals} onChange={(e) => setRivals(e.target.value)} placeholder="Name, theirsite.com" /><span className={s.faint}>One on each line. Don't know them? Leave it empty: the scan suggests names it keeps seeing. Drafts never name anyone on this list.</span></label>

        <fieldset className={s.group} style={{ border: 0, borderTop: '2px solid', margin: 0, paddingInline: 0 }}>
          <legend className={r.h3} style={{ padding: 0, float: 'left', width: '100%' }}>Where to look</legend>
          <div className={s.ticks}>{ENGINES.map((x) => <label key={x.id} className={s.tick}><input type="checkbox" checked={p.engines.includes(x.id)} onChange={(e) => set({ engines: e.target.checked ? [...p.engines, x.id] : p.engines.filter((i: EngineId) => i !== x.id) })} />{x.name}{!tool.keys[x.key] && <span className={s.faint}>(no key)</span>}</label>)}</div>
          <div className={s.pair}>
            <label className={s.field}><span className={s.label}>Town or city</span><input className={s.box} value={p.city ?? ''} onChange={(e) => set({ city: e.target.value })} /></label>
            <label className={s.field}><span className={s.label}>State or region</span><input className={s.box} value={p.region ?? ''} onChange={(e) => set({ region: e.target.value })} placeholder="Massachusetts" /></label>
            <label className={s.field}><span className={s.label}>Country, two letters</span><input className={s.box} value={p.country} maxLength={2} onChange={(e) => set({ country: e.target.value })} /></label>
          </div>
          <p className={s.faint}>Fill in the town if your customers are local, and it asks as someone there would. Leave it blank if you sell everywhere. Gemini and Copilot have no setting for this, so it is added to the question. DuckDuckGo, Yahoo and Yandex can't use a town. Changing it starts a new line in Over time.</p>
          <p className={s.faint}>{asks.length ? `Each scan sends ${asks.map((x) => `${count(x.n, 'request')} to ${x.name}`).join(', ')}. AI Overviews sometimes need one more each.` : 'Connect at least one service below, or add answers by hand for free.'}</p>
        </fieldset>

        <div className={s.group}>
          <h3 className={r.h3}>Connections</h3>
          <p>You only need the ones you want to use. Each service bills you directly, if at all, so set a spending limit in your account there. Keys are saved in <code style={{ overflowWrap: 'anywhere' }}>{tool.folder}</code> on this computer and are sent only to the service they belong to.</p>
          {KEYS.map((k) => <Secret key={k.id} id={k.id} name={k.name} note={k.note} get={k.get} tool={tool} onTool={onTool} />)}
        </div>

        <div className={s.group}>
          <h3 className={r.h3}>Publishing</h3>
          <label className={s.field}><span className={s.label}>Send finished pages to</span>
            <select className={s.box} value={pub?.kind ?? ''} onChange={(e) => set({ publish: e.target.value === 'github' ? { kind: 'github', repo: '', branch: 'main', folder: '', mode: 'pull' } : e.target.value === 'wordpress' ? { kind: 'wordpress', url: '', user: '', status: 'publish' } : null })}>
              <option value="">Nowhere yet, I'll copy them</option><option value="github">A website built from GitHub</option><option value="wordpress">WordPress</option>
            </select></label>
          {pub?.kind === 'github' && <>
            <div className={s.pair}>
              <label className={s.field}><span className={s.label}>Repository</span><input className={s.box} required placeholder="owner/name" value={pub.repo} onChange={(e) => set({ publish: { ...pub, repo: e.target.value } })} /></label>
              <label className={s.field}><span className={s.label}>Folder for pages</span><input className={s.box} placeholder="content/articles" value={pub.folder} onChange={(e) => set({ publish: { ...pub, folder: e.target.value } })} /></label>
              <label className={s.field}><span className={s.label}>Branch</span><input className={s.box} value={pub.branch} onChange={(e) => set({ publish: { ...pub, branch: e.target.value } })} /></label>
              <label className={s.field}><span className={s.label}>When you press Publish</span><select className={s.box} value={pub.mode} onChange={(e) => set({ publish: { ...pub, mode: e.target.value as 'pull' } })}><option value="pull">Open a pull request</option><option value="commit">Add it to the branch</option></select></label>
            </div>
            <Secret id="github" name="GitHub token" note="Fine-grained, for that one repository, with write access to contents and pull requests." get="https://github.com/settings/personal-access-tokens/new" tool={tool} onTool={onTool} />
          </>}
          {pub?.kind === 'wordpress' && <>
            <div className={s.pair}>
              <label className={s.field}><span className={s.label}>WordPress address</span><input className={s.box} required placeholder="https://example.com" value={pub.url} onChange={(e) => set({ publish: { ...pub, url: e.target.value } })} /></label>
              <label className={s.field}><span className={s.label}>Username</span><input className={s.box} required value={pub.user} onChange={(e) => set({ publish: { ...pub, user: e.target.value } })} /></label>
              <label className={s.field}><span className={s.label}>When you press Publish</span><select className={s.box} value={pub.status} onChange={(e) => set({ publish: { ...pub, status: e.target.value as 'publish' } })}><option value="publish">Put it live</option><option value="draft">Save it as a draft</option></select></label>
            </div>
            <Secret id="wordpress" name="Application password" note="In WordPress: Users, Profile, Application Passwords. Not your normal password." tool={tool} onTool={onTool} />
          </>}
        </div>
        {problem && <p className={s.warn} role="alert">{problem.message}. {problem.hint}</p>}
        <div className={s.row}><button className={s.strong} disabled={busy}>{busy ? 'Saving' : 'Save'}</button></div>
      </form>
    </Drawer>
  )
}
