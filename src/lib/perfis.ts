/** De quem é um recorrente ou uma parcela. */
export type DonoId = "kauan" | "casa";
/** O Wizard não é dono de dados: ele lê os do Kauan. */
export type PerfilId = DonoId | "wizard";
type TelaId =
  | "central"
  | "planejamento"
  | "recorrentes"
  | "pilares"
  | "parcelas"
  | "orcamentos"
  | "investimentos"
  | "faturas"
  | "compras"
  | "extrator"
  | "wizard"
  | "contas"
  | "calendario"
  | "relatorios"
  | "nomes";

type Tela = { id: TelaId; nome: string; href: string };

export type Perfil = {
  id: PerfilId;
  nome: string;
  /** Telas do menu superior, na ordem em que aparecem. */
  telas: Tela[];
};

/** Fica ao lado da troca de perfil: os dados dele servem a todos. */
export const EXTRATOR: Tela = { id: "extrator", nome: "Extrator", href: "/extrator" };
export const TELAS_EXTRATOR: Tela[] = [
  EXTRATOR,
  { id: "nomes", nome: "Nomes", href: "/extrator/nomes" },
];

/** Quem usa o app: as contas e os saldos são dele. */
export const DONO = "Kauan";

/** Quem divide os gastos da casa. */
export const MORADORES = [DONO, "Erick", "Victor"];

export const PERFIS: Perfil[] = [
  {
    id: "kauan",
    nome: "Kauan",
    telas: [
      { id: "planejamento", nome: "Planejamento", href: "/" },
      { id: "central", nome: "Central", href: "/central" },
      { id: "recorrentes", nome: "Recorrentes", href: "/recorrentes" },
      { id: "pilares", nome: "Pilares", href: "/pilares" },
      { id: "parcelas", nome: "Parcelas", href: "/parcelas" },
      { id: "orcamentos", nome: "Orçamentos", href: "/orcamentos" },
      { id: "investimentos", nome: "Investimentos", href: "/investimentos" },
    ],
  },
  {
    id: "casa",
    nome: "Casa",
    telas: [
      { id: "planejamento", nome: "Planejamento", href: "/casa" },
      { id: "recorrentes", nome: "Recorrentes", href: "/casa/recorrentes" },
      { id: "faturas", nome: "Faturas", href: "/casa/faturas" },
      { id: "parcelas", nome: "Parcelas", href: "/casa/parcelas" },
      { id: "compras", nome: "Compras", href: "/casa/compras" },
    ],
  },
  {
    id: "wizard",
    nome: "Wizard",
    telas: [
      { id: "wizard", nome: "Visão geral", href: "/wizard" },
      { id: "contas", nome: "Contas", href: "/wizard/contas" },
      { id: "calendario", nome: "Calendário", href: "/wizard/calendario" },
      { id: "orcamentos", nome: "Orçamentos", href: "/wizard/orcamentos" },
      { id: "investimentos", nome: "Investimentos", href: "/wizard/investimentos" },
      { id: "relatorios", nome: "Relatórios", href: "/wizard/relatorios" },
    ],
  },
];
