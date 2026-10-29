import Image from "next/image";

const INSTAGRAM_RODEGHIERO_TECH = "https://www.instagram.com/rodeghierotech/";

export function DeveloperCredit() {
  return (
    <a
      href={INSTAGRAM_RODEGHIERO_TECH}
      target="_blank"
      rel="noreferrer"
      className="mb-2 flex items-center gap-2 rounded-lg px-2 py-1.5 text-text-muted transition-colors hover:bg-surface-hover hover:text-text-secondary"
      aria-label="Desenvolvido por Rodeghiero Tech. Abrir Instagram em nova aba."
    >
      <Image
        src="/rodeghierotech-logo.png"
        alt="Rodeghiero Tech"
        width={28}
        height={28}
        className="h-7 w-7 shrink-0 object-contain"
      />
      <span className="min-w-0 text-[10px] leading-tight">
        <span className="block">Desenvolvido por</span>
        <strong className="block truncate text-xs font-semibold text-text-secondary">Rodeghiero Tech</strong>
      </span>
    </a>
  );
}
