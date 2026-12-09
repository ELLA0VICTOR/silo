import { useRef, useState, type DragEvent } from 'react'
import { FiKey, FiLock, FiPlus, FiUploadCloud } from 'react-icons/fi'
import { newSessionWallet, parseKeyFile, walletFromKey, type Wallet } from './wallets.ts'

/** Load test wallets: drop the Pharos A/B/C pack or Silo's .env, paste one key, or create a fresh session key. */
export function ImportWallet({ onAdd, compact = false }: { onAdd: (wallets: Wallet[]) => void; compact?: boolean }) {
  const [dragging, setDragging] = useState(false)
  const [paste, setPaste] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const readFile = async (file: File) => {
    const wallets = parseKeyFile(await file.text())
    if (wallets.length === 0) return setMessage('No private keys found in that file. Expected lines like PRIVATE_KEY_A=0x…')
    setMessage(null)
    onAdd(wallets)
  }
  const onDrop = (event: DragEvent) => {
    event.preventDefault()
    setDragging(false)
    const file = event.dataTransfer.files[0]
    if (file) void readFile(file)
  }
  const addPasted = () => {
    const wallet = walletFromKey(paste)
    if (!wallet) return setMessage('That is not a 32-byte hex private key.')
    setPaste('')
    setMessage(null)
    onAdd([wallet])
  }

  return (
    <div className={compact ? '' : 'mx-auto max-w-[620px]'}>
      <div
        onDragOver={(event) => { event.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onClick={() => fileRef.current?.click()}
        role="button" tabIndex={0}
        onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') fileRef.current?.click() }}
        className={`group grid cursor-pointer place-items-center rounded-[26px] border border-dashed px-8 text-center transition-colors duration-200 ${compact ? 'py-8' : 'py-14'} ${dragging ? 'border-accent/70 bg-accent/[0.04]' : 'border-white/[.14] bg-[#0a0a0b] hover:border-white/25'}`}>
        <span className="grid h-12 w-12 place-items-center rounded-[14px] border border-white/[.09] bg-[#141416] text-[#c9bdf0]"><FiUploadCloud size={20} /></span>
        <p className="mt-5 text-[17px] font-[620] text-paper">Drop your wallet pack</p>
        <p className="mt-2 max-w-[34ch] text-[14px] leading-relaxed text-mute">The Pharos A/B/C <span className="font-mono text-[13px]">.env</span> file, or Silo's own. Or click to choose a file.</p>
        <input ref={fileRef} type="file" accept=".env,text/plain,*" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) void readFile(file); event.target.value = '' }} />
      </div>

      <div className="mt-3 flex gap-2">
        <div className="flex flex-1 items-center gap-2 rounded-[14px] border border-white/[.09] bg-[#0a0a0b] px-3.5">
          <FiKey className="shrink-0 text-dim" size={15} />
          <input value={paste} onChange={(event) => setPaste(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') addPasted() }}
            type="password" autoComplete="off" spellCheck={false} placeholder="Or paste a testnet private key"
            className="h-11 w-full bg-transparent font-mono text-[13px] text-paper placeholder:text-dim focus:outline-none" />
        </div>
        <button onClick={addPasted} className="rounded-[14px] border border-white/[.14] px-4 text-[14px] font-[620] text-paper transition-colors hover:border-white/30">Add</button>
        <button onClick={() => onAdd([newSessionWallet()])} title="Create a fresh key that has never been used on Pharos"
          className="inline-flex items-center gap-1.5 rounded-[14px] border border-white/[.14] px-4 text-[14px] font-[620] text-paper transition-colors hover:border-white/30">
          <FiPlus size={15} /> New key
        </button>
      </div>

      {message && <p className="mt-3 text-[13.5px] text-rose">{message}</p>}
      <p className="mt-4 flex items-start gap-2 text-[12.5px] leading-relaxed text-dim">
        <FiLock className="mt-0.5 shrink-0" size={13} />
        Keys are read in this tab and held in memory only. They are never stored or sent anywhere, and reloading the page forgets them. Use testnet keys only.
      </p>
    </div>
  )
}
