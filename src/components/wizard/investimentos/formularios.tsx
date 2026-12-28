import { useState } from "react";
import { Trash2Icon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { useAcao } from "@/components/wizard/use-acao";
import { Campo, CampoData, CampoDinheiro, CampoEscolha, Rodape } from "@/components/wizard/contas/pecas";
import { formatarCentavos, formatarData, lerCentavos } from "@/lib/financas";
import { NOME_DO_TIPO, PODE_VENCER, TIPOS_DE_ATIVO, type TipoDeAtivo } from "@/lib/investimentos";
import { formatarDecimal, lerDecimal, paraEscala, valorEmCentavos, type Operacao } from "@/lib/operacoes";
import {
  classificarAtivo,
  criarAtivo,
  excluirAtivo,
  excluirCambio,
  excluirOperacao,
  salvarCambio,
  salvarOperacao,
  salvarPreco,
} from "@/server/acoes-investimentos";
import type { AtivoDaCarteira, VisaoDosInvestimentos } from "@/server/investimentos";

const FORM = "flex flex-col gap-5 p-4";
const CIFRAO = { BRL: "R$", USD: "US$" };
type Moeda = keyof typeof CIFRAO;

/** O estado dos campos de uma compra ou venda, com a leitura dos textos digitados. */
function useOperacao(inicial: Omit<Operacao, "id" | "ativoId"> | null, moeda: Moeda, cambio: number, hoje: string) {
  const calcular = (quantidade: number, preco: number) =>
    Math.round(valorEmCentavos(quantidade, preco) * (moeda === "USD" ? cambio : 1));
  const [dados, setDados] = useState({
    tipo: inicial?.tipo ?? ("compra" as Operacao["tipo"]),
    data: inicial?.data ?? hoje,
    contaId: inicial?.contaId ?? null,
    jaContada: inicial?.jaContada ?? false,
    quantidade: inicial ? formatarDecimal(inicial.quantidade) : "",
    preco: inicial ? formatarDecimal(inicial.preco, 2) : "",
    /** Vazio usa o total calculado, que assim acompanha a quantidade e o preço na edição. */
    valor:
      inicial?.valorCentavos && inicial.valorCentavos !== calcular(inicial.quantidade, inicial.preco)
        ? formatarCentavos(inicial.valorCentavos)
        : "",
  });
  const quantidade = lerDecimal(dados.quantidade);
  const preco = lerDecimal(dados.preco);
  const total = quantidade !== null && preco !== null ? calcular(quantidade, preco) : null;

  /** A operação pronta, ou a mensagem do que falta. */
  function ler(): Omit<Operacao, "id" | "ativoId"> | string {
    if (quantidade === null) return "Informe a quantidade, como 10 ou 0,00015.";
    if (preco === null) return "Informe o preço por unidade, como 10,50.";
    const digitado = dados.valor.trim() === "" ? total : lerCentavos(dados.valor);
    if (dados.contaId !== null && (digitado === null || digitado <= 0))
      return "Informe o valor que passou pela conta, como 1.234,56.";
    return { ...dados, quantidade, preco, valorCentavos: dados.contaId === null ? null : digitado };
  }
  return { dados, mudar: (m: Partial<typeof dados>) => setDados({ ...dados, ...m }), total, ler };
}

function CamposDaOperacao({
  operacao: { dados: d, mudar, total },
  moeda,
  contas,
  hoje,
}: {
  operacao: ReturnType<typeof useOperacao>;
  moeda: Moeda;
  contas: VisaoDosInvestimentos["contasDisponiveis"];
  hoje: string;
}) {
  return (
    <>
      <CampoData rotulo="Data" required max={hoje} valor={d.data} onMudar={(data) => mudar({ data })} />
      <div className="grid grid-cols-2 gap-3">
        <Campo
          rotulo="Quantidade"
          required
          inputMode="decimal"
          valor={d.quantidade}
          onMudar={(quantidade) => mudar({ quantidade })}
        />
        <Campo
          rotulo={`Preço por unidade (${CIFRAO[moeda]})`}
          required
          inputMode="decimal"
          valor={d.preco}
          onMudar={(preco) => mudar({ preco })}
        />
      </div>
      <p className="text-muted-foreground tabular-nums" aria-live="polite">
        Total: {total === null ? "preencha a quantidade e o preço" : `R$ ${formatarCentavos(total)}`}
      </p>
      <CampoEscolha
        rotulo={d.tipo === "compra" ? "Pago com a conta" : "Recebido na conta"}
        opcoes={[
          { value: "", label: "Nenhuma: não mexer nos saldos" },
          ...contas.map((c) => ({ value: c.id, label: c.nome })),
        ]}
        valor={d.contaId ?? ""}
        onEscolher={(id) => mudar({ contaId: id || null })}
      />
      {d.contaId !== null && (
        <CampoDinheiro
          rotulo="Valor na conta (R$)"
          placeholder={total === null ? "0,00" : formatarCentavos(total)}
          ajuda="Em branco, usa o total. Preencha se houve taxa ou outro câmbio."
          valor={d.valor}
          onMudar={(valor) => mudar({ valor })}
        />
      )}
    </>
  );
}

export function FormOperacao({
  operacao: o,
  ativoId: inicial,
  visao,
  onFechar,
}: {
  operacao: Operacao | null;
  ativoId: string;
  visao: VisaoDosInvestimentos;
  onFechar: () => void;
}) {
  const acao = useAcao();
  const [ativoId, setAtivoId] = useState(inicial);
  const { moeda } = visao.ativos.find((a) => a.id === ativoId)!;
  const operacao = useOperacao(o, moeda, visao.cambio, visao.hoje);
  const { dados, mudar } = operacao;

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    const lida = operacao.ler();
    if (typeof lida === "string") return acao.setErro(lida);
    acao.executar(() => salvarOperacao({ ...lida, ativoId }, o?.id ?? null), onFechar);
  }
  return (
    <form className={FORM} onSubmit={salvar}>
      {!o && (
        <CampoEscolha
          rotulo="Ativo"
          opcoes={visao.ativos.map((a) => ({ value: a.id, label: `${a.nome} (${a.instituicao})` }))}
          valor={ativoId}
          onEscolher={setAtivoId}
        />
      )}
      <CampoEscolha
        rotulo="Operação"
        opcoes={[
          { value: "compra", label: "Compra" },
          { value: "venda", label: "Venda" },
        ]}
        valor={dados.tipo}
        onEscolher={(tipo) => mudar({ tipo })}
      />
      <CamposDaOperacao operacao={operacao} moeda={moeda} contas={visao.contasDisponiveis} hoje={visao.hoje} />
      <Label className="items-start leading-normal font-normal">
        <Checkbox checked={dados.jaContada} onCheckedChange={(jaContada) => mudar({ jaContada })} />
        <span>
          A quantidade atual já inclui esta operação
          <span className="block text-xs text-muted-foreground">
            Marque para registrar algo antigo sem mudar a quantidade do ativo.
          </span>
        </span>
      </Label>
      <Rodape
        acao={acao}
        onExcluir={o ? () => acao.executar(() => excluirOperacao(o.id), onFechar) : undefined}
        avisoAoExcluir="A quantidade do ativo e o saldo da conta voltam ao que eram sem esta operação."
      />
    </form>
  );
}

type Classificacao = { tipo: TipoDeAtivo | null; vencimento: string | null };

function CamposDaClassificacao({
  dados: d,
  onMudar,
}: {
  dados: Classificacao;
  onMudar: (dados: Classificacao) => void;
}) {
  return (
    <>
      <CampoEscolha<TipoDeAtivo | "">
        rotulo="Tipo"
        opcoes={[
          { value: "", label: "Sem tipo" },
          ...TIPOS_DE_ATIVO.map((t) => ({ value: t, label: NOME_DO_TIPO[t] })),
        ]}
        valor={d.tipo ?? ""}
        onEscolher={(tipo) =>
          onMudar({ tipo: tipo || null, vencimento: tipo && PODE_VENCER.includes(tipo) ? d.vencimento : null })
        }
      />
      {d.tipo && PODE_VENCER.includes(d.tipo) && (
        <CampoData
          rotulo={d.tipo === "opcao" ? "Vencimento" : "Vencimento (opcional)"}
          required={d.tipo === "opcao"}
          valor={d.vencimento ?? ""}
          onMudar={(vencimento) => onMudar({ ...d, vencimento: vencimento || null })}
        />
      )}
    </>
  );
}

export function FormNovoAtivo({ visao, onFechar }: { visao: VisaoDosInvestimentos; onFechar: () => void }) {
  const acao = useAcao();
  const [nome, setNome] = useState("");
  const [instituicao, setInstituicao] = useState(visao.instituicoes[0]);
  const [classe, setClasse] = useState(instituicao.classes[0] ?? "");
  const [classificacao, setClassificacao] = useState<Classificacao>({ tipo: null, vencimento: null });
  const operacao = useOperacao(null, instituicao.moeda, visao.cambio, visao.hoje);

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    const compra = operacao.ler();
    if (typeof compra === "string") return acao.setErro(compra);
    acao.executar(
      () => criarAtivo({ nome, instituicao: instituicao.nome, classe, ...classificacao }, compra),
      onFechar,
    );
  }
  return (
    <form className={FORM} onSubmit={salvar}>
      <Campo
        rotulo="Símbolo ou nome"
        placeholder="FUND11"
        required
        pattern=".*\S.*"
        maxLength={300}
        valor={nome}
        onMudar={setNome}
      />
      <CampoEscolha
        rotulo="Instituição"
        opcoes={visao.instituicoes.map((i) => ({ value: i.nome, label: i.nome }))}
        valor={instituicao.nome}
        onEscolher={(escolhida) => {
          const nova = visao.instituicoes.find((i) => i.nome === escolhida)!;
          setInstituicao(nova);
          setClasse(nova.classes[0] ?? "");
        }}
      />
      <CampoEscolha
        rotulo="Classe"
        opcoes={instituicao.classes.map((c) => ({ value: c, label: c }))}
        valor={classe}
        onEscolher={setClasse}
      />
      <CamposDaClassificacao dados={classificacao} onMudar={setClassificacao} />
      <CamposDaOperacao
        operacao={operacao}
        moeda={instituicao.moeda}
        contas={visao.contasDisponiveis}
        hoje={visao.hoje}
      />
      <Rodape acao={acao} />
    </form>
  );
}

export function FormPreco({ ativo: a, hoje, onFechar }: { ativo: AtivoDaCarteira; hoje: string; onFechar: () => void }) {
  const acao = useAcao();
  const [preco, setPreco] = useState(formatarDecimal(a.preco, 2));
  const [data, setData] = useState(hoje);

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    const lido = lerDecimal(preco);
    if (lido === null) return acao.setErro("Informe o preço por unidade, como 10,50.");
    acao.executar(() => salvarPreco(a.id, data, lido), onFechar);
  }
  return (
    <form className={FORM} onSubmit={salvar}>
      <Campo
        rotulo={`Preço por unidade (${CIFRAO[a.moeda]})`}
        required
        inputMode="decimal"
        valor={preco}
        onMudar={setPreco}
      />
      <CampoData
        rotulo="Data"
        required
        max={hoje}
        ajuda="Uma data passada corrige o histórico. Vale o preço mais recente."
        valor={data}
        onMudar={setData}
      />
      <Rodape acao={acao} />
    </form>
  );
}

export function FormCambio({ visao: { cambio, cambios, hoje } }: { visao: VisaoDosInvestimentos }) {
  const acao = useAcao();
  const [taxa, setTaxa] = useState(formatarDecimal(paraEscala(cambio), 2));
  const [data, setData] = useState(hoje);

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    const lida = lerDecimal(taxa);
    if (lida === null) return acao.setErro("Informe o dólar em reais, como 5,43.");
    acao.executar(() => salvarCambio(data, lida));
  }
  return (
    <>
      <form className={FORM} onSubmit={salvar}>
        <Campo rotulo="Dólar (R$)" required inputMode="decimal" valor={taxa} onMudar={setTaxa} />
        <CampoData
          rotulo="Data"
          required
          max={hoje}
          ajuda="Vale até a próxima data informada. A mesma data substitui o valor."
          valor={data}
          onMudar={setData}
        />
        <Rodape acao={acao} />
      </form>
      {cambios.length > 0 && (
        <ul className="divide-y border-y text-sm tabular-nums">
          {cambios.map((c) => {
            const dia = formatarData(c.id, { day: "2-digit", month: "2-digit", year: "numeric" });
            return (
              <li key={c.id} className="flex items-center gap-3 py-2 pr-3 pl-4">
                <span className="flex-1">{dia}</span>
                <span>{formatarDecimal(c.taxa, 2)}</span>
                {cambios.length > 1 && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    title="Excluir"
                    aria-label={`Excluir o dólar de ${dia}`}
                    disabled={acao.pendente}
                    onClick={() => acao.executar(() => excluirCambio(c.id))}
                  >
                    <Trash2Icon />
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

export function FormAtivo({ ativo: a, onFechar }: { ativo: AtivoDaCarteira; onFechar: () => void }) {
  const acao = useAcao();
  const [dados, setDados] = useState<Classificacao>({ tipo: a.tipo, vencimento: a.vencimento });
  return (
    <form
      className={FORM}
      onSubmit={(e) => {
        e.preventDefault();
        acao.executar(() => classificarAtivo(a.id, dados), onFechar);
      }}
    >
      <CamposDaClassificacao dados={dados} onMudar={setDados} />
      <p className="text-xs text-muted-foreground">
        O nome e a quantidade sem registro de compra são editados em Investimentos, no perfil Kauan.
      </p>
      <Rodape
        acao={acao}
        onExcluir={a.temOperacoes ? undefined : () => acao.executar(() => excluirAtivo(a.id), onFechar)}
        avisoAoExcluir="O ativo sai da carteira, com todo o histórico de preços dele."
      />
    </form>
  );
}
