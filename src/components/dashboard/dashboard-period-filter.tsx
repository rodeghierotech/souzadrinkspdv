"use client";

import { useEffect, useState } from "react";
import { CalendarDays } from "lucide-react";
import type { DashboardPeriodInput, DashboardPeriodPreset } from "@/lib/domain/dashboard-period";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Props = { valor: DashboardPeriodInput; onChange: (proximo: DashboardPeriodInput) => void };
const opcoes: Array<{ value: DashboardPeriodPreset; label: string }> = [
  { value: "hoje", label: "Hoje" },
  { value: "ontem", label: "Ontem" },
  { value: "7d", label: "Últimos 7 dias" },
  { value: "30d", label: "Últimos 30 dias" },
  { value: "personalizado", label: "Personalizado" },
];

export function DashboardPeriodFilter({ valor, onChange }: Props) {
  const [modo, setModo] = useState<DashboardPeriodPreset>(valor.periodo ?? "hoje");
  const [inicio, setInicio] = useState(valor.inicio ?? "");
  const [fim, setFim] = useState(valor.fim ?? "");
  const personalizado = modo === "personalizado";
  const periodoInvalido = Boolean(inicio && fim && inicio > fim);

  useEffect(() => { setModo(valor.periodo ?? "hoje"); setInicio(valor.inicio ?? ""); setFim(valor.fim ?? ""); }, [valor.periodo, valor.inicio, valor.fim]);

  function selecionar(periodo: DashboardPeriodPreset) {
    if (periodo === "personalizado") {
      setModo(periodo);
      return;
    }
    setModo(periodo);
    onChange({ periodo });
  }

  return <div className="flex flex-wrap items-center gap-2" aria-label="Filtro de período">
    <Select value={modo} onValueChange={(value) => selecionar(value as DashboardPeriodPreset)}>
      <SelectTrigger className="w-[172px]"><CalendarDays className="mr-2 h-4 w-4 text-gold" /><SelectValue /></SelectTrigger>
      <SelectContent>{opcoes.map((opcao) => <SelectItem value={opcao.value} key={opcao.value}>{opcao.label}</SelectItem>)}</SelectContent>
    </Select>
    {personalizado && <>
      <Input aria-label="Data inicial" type="date" value={inicio} onChange={(event) => setInicio(event.target.value)} className="w-[146px]" />
      <Input aria-label="Data final" type="date" value={fim} onChange={(event) => setFim(event.target.value)} className="w-[146px]" />
      <Button type="button" size="sm" onClick={() => onChange({ periodo: "personalizado", inicio, fim })} disabled={!inicio || !fim || periodoInvalido}>Aplicar</Button>
      {periodoInvalido && <span className="text-xs text-danger">A data final deve ser posterior à inicial.</span>}
    </>}
  </div>;
}
