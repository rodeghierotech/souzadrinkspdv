"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type IceChoiceDialogProps = {
  open: boolean;
  produtoNome: string | null;
  onChoose: (geloNovo: boolean) => void;
  onClose: () => void;
};

export function IceChoiceDialog({ open, produtoNome, onChoose, onClose }: IceChoiceDialogProps) {
  return <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}><DialogContent><DialogHeader><DialogTitle>Gelo é novo?</DialogTitle><DialogDescription>{produtoNome ? `Escolha como preparar ${produtoNome}.` : "Escolha como preparar o copão."}</DialogDescription></DialogHeader><div className="grid gap-2 sm:grid-cols-2"><Button type="button" className="h-auto min-h-20 flex-col items-start gap-1 px-4 py-3 text-left" onClick={() => onChoose(true)}><span>Sim, gelo novo</span><span className="text-xs font-normal opacity-80">Mantém o preço cadastrado</span></Button><Button type="button" variant="outline" className="h-auto min-h-20 flex-col items-start gap-1 px-4 py-3 text-left" onClick={() => onChoose(false)}><span>Não, sem gelo</span><span className="text-xs font-normal text-success">R$ 2,00 de desconto</span></Button></div><DialogFooter><Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button></DialogFooter></DialogContent></Dialog>;
}
