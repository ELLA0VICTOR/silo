export function LogoMark({ size = 28, className = '' }: { size?: number; className?: string }) {
  return (
    <img src={`${import.meta.env.BASE_URL}favicon.svg`} width={size} height={size} alt="" className={className} />
  )
}

export function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 text-[#f5f5f6] ${className}`}>
      <LogoMark size={38} className="size-8 shrink-0 sm:size-[38px]" />
      <span className="text-[19px] font-[700] leading-none tracking-[-0.035em] sm:text-[21px]">Silo</span>
    </span>
  )
}
