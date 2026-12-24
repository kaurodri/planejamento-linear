import { Escolha, type Opcao } from "@/components/extrator/escolha";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  NOME_TIPO_CSV,
  type ModoTipo,
  type OpcoesCsv,
  type Papel,
  type PreviaCsv,
  type TipoLancamento,
} from "@/lib/extrator";
import { cn } from "@/lib/utils";

const PAPEIS: Opcao<Papel>[] = [
  { value: "ignorar", label: "Não importar" },
  { value: "data", label: "Data" },
  { value: "descricao", label: "Nome do lançamento" },
  { value: "valor", label: "Valor" },
  { value: "tipo", label: "Tipo" },
  { value: "saldo", label: "Saldo" },
  { value: "categoria", label: "Categoria" },
  { value: "observacoes", label: "Observações" },
  { value: "parcela", label: "Parcela" },
];

export const TIPOS = Object.entries(NOME_TIPO_CSV).map(([value, label]) => ({
  value: value as TipoLancamento,
  label,
}));

const SEM_TIPO: Opcao<TipoLancamento | ""> = { value: "", label: "Escolha" };

const MODOS: Opcao<ModoTipo>[] = [
  { value: "fixo", label: "O mesmo para o arquivo todo" },
  { value: "coluna", label: "Vem de uma coluna" },
  { value: "sinal", label: "Pelo sinal do valor" },
  { value: "manual", label: "Escolho linha a linha" },
];

const SEPARADORES: Record<string, string> = {
  ";": "Ponto e vírgula",
  ",": "Vírgula",
  "\t": "Tabulação",
  "|": "Barra vertical",
};
const CODIFICACOES: Record<string, string> = {
  "utf-8": "UTF-8",
  cp1252: "Latin-1 (Windows)",
  "utf-16": "UTF-16",
};
const DATAS: Record<string, string> = {
  dma: "Dia/mês/ano",
  mda: "Mês/dia/ano",
  amd: "Ano-mês-dia",
};
const DECIMAIS: Record<string, string> = { ",": "Vírgula (1.234,56)", ".": "Ponto (1,234.56)" };

/** "Automático" mostra o que foi detectado. */
const comAutomatico = (nomes: Record<string, string>, detectado: string | null): Opcao<string>[] => [
  { value: "", label: detectado ? `Automático: ${nomes[detectado]}` : "Escolha" },
  ...Object.entries(nomes).map(([value, label]) => ({ value, label })),
];

function Campo({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-48 flex-1 flex-col gap-1.5">
      <span className="leading-none font-medium">{rotulo}</span>
      {children}
    </div>
  );
}

export function MapearCsv({
  previa,
  opcoes,
  onMudar,
  onPerfil,
}: {
  previa: PreviaCsv;
  opcoes: OpcoesCsv;
  onMudar: (mudanca: Partial<OpcoesCsv>, digitando?: boolean) => void;
  onPerfil: (perfil: string) => void;
}) {
  const { detectado } = previa;
  const papeis = opcoes.papeis ?? [];
  const temNome = papeis.includes("descricao");
  // As escolhas por linha valem para a numeração e os tipos de antes.
  const semLinhas = { tipos: {}, decisoes: {} };

  return (
    <>
      {previa.perfis.length > 0 && (
        <Campo rotulo="Perfil de importação">
          <Escolha
            rotulo="Perfil de importação"
            className="w-full max-w-sm"
            opcoes={[
              { value: "", label: "Nenhum" },
              ...previa.perfis.map((p) => ({ value: p, label: p })),
            ]}
            valor={previa.perfil ?? ""}
            onEscolher={onPerfil}
          />
        </Campo>
      )}

      <div className="flex flex-wrap gap-3">
        <Campo rotulo="Como definir o tipo">
          <Escolha
            rotulo="Como definir o tipo"
            className="w-full"
            opcoes={MODOS}
            valor={opcoes.modo_tipo}
            onEscolher={(modo_tipo) => onMudar({ modo_tipo, tipos: {} })}
          />
        </Campo>
        {opcoes.modo_tipo === "fixo" && (
          <Campo rotulo="Tipo">
            <Escolha
              rotulo="Tipo"
              className="w-full"
              opcoes={opcoes.tipo ? TIPOS : [SEM_TIPO, ...TIPOS]}
              valor={opcoes.tipo ?? ""}
              onEscolher={(tipo) => onMudar({ tipo: tipo || null, tipos: {} })}
            />
          </Campo>
        )}
        {opcoes.modo_tipo === "sinal" && (
          <Campo rotulo="Valor negativo é">
            <Escolha
              rotulo="Valor negativo é"
              className="w-full"
              opcoes={[
                { value: "saida", label: "Saída" },
                { value: "entrada", label: "Entrada" },
              ]}
              valor={opcoes.negativo_e_entrada ? "entrada" : "saida"}
              onEscolher={(v) => onMudar({ negativo_e_entrada: v === "entrada" })}
            />
          </Campo>
        )}
        <div className="flex min-w-48 flex-1 flex-col gap-1.5">
          <Label htmlFor="csv-nome">{temNome ? "Nome do grupo (opcional)" : "Nome do lançamento"}</Label>
          <Input
            id="csv-nome"
            autoComplete="off"
            maxLength={200}
            placeholder="Ex.: Supermercado"
            value={opcoes.nome}
            onChange={(e) => onMudar({ nome: e.target.value }, true)}
          />
        </div>
        {(opcoes.tipo === "fatura" || opcoes.modo_tipo !== "fixo") && (
          <div className="flex min-w-48 flex-1 flex-col gap-1.5">
            <Label htmlFor="csv-fatura">Nome da fatura (opcional)</Label>
            <Input
              id="csv-fatura"
              autoComplete="off"
              maxLength={200}
              placeholder="Ex.: Cartão X – dezembro"
              value={opcoes.fatura}
              onChange={(e) => onMudar({ fatura: e.target.value }, true)}
            />
          </div>
        )}
      </div>

      {opcoes.modo_tipo === "coluna" && Object.keys(previa.equivalencias).length > 0 && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 font-medium">O que cada valor da coluna de tipo significa</legend>
          {Object.entries(previa.equivalencias).map(([texto, tipo]) => (
            <div key={texto} className="flex items-center gap-3">
              <span className="w-40 truncate">{texto}</span>
              <Escolha
                rotulo={`Tipo de ${texto}`}
                className="w-40"
                opcoes={[SEM_TIPO, ...TIPOS]}
                valor={opcoes.equivalencias[texto] ?? tipo ?? ""}
                onEscolher={(novo) =>
                  onMudar({ equivalencias: { ...opcoes.equivalencias, [texto]: novo || null } })
                }
              />
            </div>
          ))}
        </fieldset>
      )}

      <fieldset className="flex flex-col">
        <legend className="mb-1 font-medium">Colunas do arquivo</legend>
        <ul className="divide-y border-y">
          {previa.colunas.map((c, n) => (
            <li key={n} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
              <div className="min-w-40 flex-1">
                <p className={cn("wrap-anywhere", papeis[n] === "ignorar" && "text-muted-foreground")}>
                  {c.nome} <span className="text-muted-foreground">({c.conteudo})</span>
                </p>
                <p className="line-clamp-1 text-muted-foreground">{c.exemplos.join(" · ")}</p>
              </div>
              <Escolha
                rotulo={`Usar ${c.nome} como`}
                className="w-48"
                opcoes={PAPEIS}
                valor={papeis[n] ?? "ignorar"}
                onEscolher={(papel) =>
                  onMudar({ papeis: papeis.map((p, k) => (k === n ? papel : p)) })
                }
              />
            </li>
          ))}
        </ul>
      </fieldset>

      <fieldset className="flex flex-wrap gap-3">
        <legend className="mb-2 font-medium">Leitura do arquivo</legend>
        <Campo rotulo="Separador">
          <Escolha
            rotulo="Separador"
            className="w-full"
            opcoes={comAutomatico(SEPARADORES, detectado.separador)}
            valor={opcoes.separador ?? ""}
            onEscolher={(v) =>
              onMudar({ separador: v || null, cabecalho: null, papeis: null, ...semLinhas })
            }
          />
        </Campo>
        <Campo rotulo="Codificação">
          <Escolha
            rotulo="Codificação"
            className="w-full"
            opcoes={comAutomatico(CODIFICACOES, detectado.codificacao)}
            valor={opcoes.codificacao ?? ""}
            onEscolher={(v) => onMudar({ codificacao: v || null })}
          />
        </Campo>
        <Campo rotulo="Cabeçalho">
          <Escolha
            rotulo="Cabeçalho"
            className="w-full"
            opcoes={[
              {
                value: "",
                label:
                  opcoes.cabecalho === null
                    ? `Automático: ${detectado.cabecalho ? `linha ${detectado.cabecalho}` : "não tem"}`
                    : "Automático",
              },
              { value: "0", label: "Não tem" },
              ...Array.from({ length: 15 }, (_, k) => ({
                value: String(k + 1),
                label: `Linha ${k + 1}`,
              })),
            ]}
            valor={opcoes.cabecalho === null ? "" : String(opcoes.cabecalho)}
            onEscolher={(v) =>
              onMudar({ cabecalho: v === "" ? null : Number(v), papeis: null, ...semLinhas })
            }
          />
        </Campo>
        <Campo rotulo="Formato da data">
          <Escolha
            rotulo="Formato da data"
            className="w-full"
            opcoes={comAutomatico(DATAS, detectado.formato_data)}
            valor={opcoes.formato_data ?? ""}
            onEscolher={(v) => onMudar({ formato_data: (v || null) as OpcoesCsv["formato_data"] })}
          />
        </Campo>
        <Campo rotulo="Separador decimal">
          <Escolha
            rotulo="Separador decimal"
            className="w-full"
            opcoes={comAutomatico(DECIMAIS, detectado.decimal)}
            valor={opcoes.decimal ?? ""}
            onEscolher={(v) => onMudar({ decimal: (v || null) as OpcoesCsv["decimal"] })}
          />
        </Campo>
      </fieldset>

      {previa.faltam.length > 0 && (
        <div className="rounded-lg bg-atencao px-3 py-2 text-atencao-foreground">
          <p className="font-medium">Falta definir:</p>
          <ul className="list-disc pl-5">
            {previa.faltam.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
