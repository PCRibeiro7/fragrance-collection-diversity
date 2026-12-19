import { X } from 'lucide-react'
import { useLayoutEffect, useRef, type PropsWithChildren, type ReactNode } from 'react'

interface ModalProps extends PropsWithChildren {
  title: string
  eyebrow?: string
  onClose: () => void
  error?: string | null
  footer?: ReactNode
  wide?: boolean
  dismissDisabled?: boolean
}

export function Modal({ title, eyebrow, onClose, error, footer, wide, dismissDisabled, children }: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const dialog = dialogRef.current!
    if (dialog.showModal) dialog.showModal()
    else dialog.setAttribute('open', '')
    return () => dialog.close?.()
  }, [])

  useLayoutEffect(() => {
    const body = bodyRef.current!
    body.scrollTop = 0
    body.querySelector<HTMLElement>('input:not([type="radio"], [type="range"]), textarea')?.focus({ preventScroll: true })
  }, [title])

  return (
    <dialog
      ref={dialogRef}
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onCancel={(event) => {
        event.preventDefault()
        if (!dismissDisabled) onClose()
      }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !dismissDisabled) onClose()
      }}
    >
      <section className={`modal ${wide ? 'modal--wide' : ''}`}>
        <header className="modal__header">
          <div>
            {eyebrow && <p className="eyebrow">{eyebrow}</p>}
            <h2 id="modal-title">{title}</h2>
          </div>
          <button className="icon-button" type="button" aria-label="Close" onClick={onClose} disabled={dismissDisabled}>
            <X size={19} />
          </button>
        </header>
        <div ref={bodyRef} className="modal__body">{children}</div>
        {error && <p role="alert" className="form-error">{error}</p>}
        {footer && <footer className="modal__footer">{footer}</footer>}
      </section>
    </dialog>
  )
}
