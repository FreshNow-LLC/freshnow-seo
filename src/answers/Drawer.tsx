import { Dialog } from 'radix-ui'
import type { ReactNode } from 'react'
import * as r from '../styles/report.css.ts'
import * as s from '../styles/answers.css.ts'

export function Drawer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <Dialog.Root open onOpenChange={(o) => { if (!o) onClose() }}>
      <Dialog.Portal>
        <Dialog.Overlay className={s.veil} />
        <Dialog.Content className={s.dialog} aria-describedby={undefined}>
          <div className={s.dialogHead}><Dialog.Title className={r.h2}>{title}</Dialog.Title><Dialog.Close className={r.button}>Close</Dialog.Close></div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
