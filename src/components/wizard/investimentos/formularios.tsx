import { useState } from "react";
import { PlusIcon, Trash2Icon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAcao } from "@/components/wizard/use-acao";
import { Campo, CampoData, CampoDinheiro, CampoEscolha, Rodape } from "@/components/wizard/contas/pecas";
import { formatarCentavos, formatarData, lerCentavos } from "@/lib/financas";
import {
  acharMoeda,
  NOME_DO_TIPO,
  PODE_VENCER,
  REAL,
  TIPOS_DE_ATIVO,
  type Moeda,
  type TipoDeAtivo,
} from "@/lib/investimentos";
import { formatarDecimal, lerDecimal, paraEscala, valorEmCentavos, type Operacao } from "@/lib/operacoes";
import {
  buscarCotacao,
  classificarAtivo,
  criarAtivo,
  excluirAtivo,
  excluirCambio,
  excluirInstituicao,
  excluirMoeda,
  excluirOperacao,
  salvarCambio,
  salvarInstituicao,
  salvarMoeda,
  salvarOperacao,
  salvarPreco,
} from "@/server/acoes-investimentos";
import type { AtivoDaCarteira, VisaoDosInvestimentos } from "@/server/investimentos";

const FORM = "flex flex-col gap-5 p-4";

/** O estado dos campos de uma compra ou venda, com a leitura dos textos digitados. */
function useOperacao(inicial: Omit<Operacao, "id" | "ativoId"> | null, moeda: Moeda, hoje: string) {
  const calcular = (quantidade: number, preco: number) =>
    Math.round(valorEmCentavos(quantidade, preco) * moeda.taxa);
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
          rotulo={`Preço por unidade (${moeda.simbolo})`}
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
  const moeda = acharMoeda(visao.moedas, visao.ativos.find((a) => a.id === ativoId)!.moeda);
  const operacao = useOperacao(o, moeda, visao.hoje);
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

function CampoMoeda({
  rotulo = "Moeda",
  moedas,
  valor,
  onEscolher,
}: {
  rotulo?: string;
  moedas: Moeda[];
  valor: string;
  onEscolher: (id: string) => void;
}) {
  return (
    <CampoEscolha
      rotulo={rotulo}
      opcoes={[REAL, ...moedas].map((m) => ({ value: m.id, label: `${m.nome} (${m.simbolo})` }))}
      valor={valor}
      onEscolher={onEscolher}
    />
  );
}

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
  const [idDaMoeda, setIdDaMoeda] = useState(instituicao.moeda);
  const moeda = acharMoeda(visao.moedas, idDaMoeda);
  const operacao = useOperacao(null, moeda, visao.hoje);

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    const compra = operacao.ler();
    if (typeof compra === "string") return acao.setErro(compra);
    acao.executar(
      () => criarAtivo({ nome, instituicao: instituicao.nome, classe, moeda: idDaMoeda, ...classificacao }, compra),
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
          setIdDaMoeda(nova.moeda);
        }}
      />
      <CampoEscolha
        rotulo="Classe"
        opcoes={instituicao.classes.map((c) => ({ value: c, label: c }))}
        valor={classe}
        onEscolher={setClasse}
      />
      <CampoMoeda moedas={visao.moedas} valor={idDaMoeda} onEscolher={setIdDaMoeda} />
      <CamposDaClassificacao dados={classificacao} onMudar={setClassificacao} />
      <CamposDaOperacao
        operacao={operacao}
        moeda={moeda}
        contas={visao.contasDisponiveis}
        hoje={visao.hoje}
      />
      <Rodape acao={acao} />
    </form>
  );
}

type Corretora = VisaoDosInvestimentos["instituicoes"][number];

export function ListaDeCorretoras({
  visao: { instituicoes, ativos, moedas },
  onAbrir,
}: {
  visao: VisaoDosInvestimentos;
  onAbrir: (corretora: Corretora | null) => void;
}) {
  return (
    <div className="flex flex-col gap-4 p-4">
      {instituicoes.length === 0 && <p className="text-muted-foreground">Nenhuma corretora cadastrada.</p>}
      <ul className="flex flex-col gap-2">
        {instituicoes.map((i) => {
          const daCorretora = ativos.filter((a) => a.instituicao === i.nome);
          const quantos = daCorretora.length;
          const simbolos = new Set(daCorretora.map((a) => a.simbolo));
          if (quantos === 0) simbolos.add(acharMoeda(moedas, i.moeda).simbolo);
          return (
            <li key={i.id}>
              <Button
                variant="outline"
                className="h-auto w-full flex-col items-start gap-0.5 py-2 text-left whitespace-normal"
                onClick={() => onAbrir(i)}
              >
                <span className="wrap-anywhere">{i.nome}</span>
                <span className="text-xs font-normal text-muted-foreground">
                  {[...simbolos].join(", ")} · {quantos === 1 ? "1 ativo" : `${quantos} ativos`} · {i.classes.join(", ")}
                </span>
              </Button>
            </li>
          );
        })}
      </ul>
      <Button className="self-start" onClick={() => onAbrir(null)}>
        <PlusIcon data-icon="inline-start" />
        Nova corretora
      </Button>
    </div>
  );
}

export function FormCorretora({
  corretora: c,
  visao,
  onFechar,
}: {
  corretora: Corretora | null;
  visao: VisaoDosInvestimentos;
  onFechar: () => void;
}) {
  const acao = useAcao();
  const [nome, setNome] = useState(c?.nome ?? "");
  const [moeda, setMoeda] = useState(c?.moeda ?? REAL.id);
  const [classes, setClasses] = useState(() =>
    (c?.classes ?? [null]).map((de) => ({ id: crypto.randomUUID(), de, nome: de ?? "" })),
  );
  const ativos = visao.ativos.filter((a) => a.instituicao === c?.nome);
  const comOperacoes = ativos.filter((a) => a.temOperacoes).map((a) => a.nome);
  const [confirmado, setConfirmado] = useState(false);

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    const dados = { nome, moeda, classes: classes.map(({ de, nome }) => ({ de, nome })) };
    acao.executar(() => salvarInstituicao(dados, c?.id ?? null), onFechar);
  }
  return (
    <form className={FORM} onSubmit={salvar}>
      <Campo rotulo="Nome" required pattern=".*\S.*" maxLength={300} valor={nome} onMudar={setNome} />
      <CampoMoeda rotulo="Moeda sugerida" moedas={visao.moedas} valor={moeda} onEscolher={setMoeda} />
      <p className="-mt-3 text-xs text-muted-foreground">
        Vem preenchida em um ativo novo. Cada ativo tem a sua moeda, e mudar aqui não mexe nos que já existem.
      </p>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 leading-none font-medium">Classes</legend>
        {classes.map((classe, i) => {
          const emUso = ativos.some((a) => a.classe === classe.de);
          return (
            <div key={classe.id} className="flex items-center gap-2">
              <Input
                aria-label={`Nome da classe ${i + 1}`}
                autoComplete="off"
                required
                pattern=".*\S.*"
                maxLength={300}
                value={classe.nome}
                onChange={(e) =>
                  setClasses(classes.map((x) => (x.id === classe.id ? { ...x, nome: e.target.value } : x)))
                }
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                title={emUso ? "Esta classe tem ativos" : "Excluir"}
                aria-label={`Excluir a classe ${classe.nome || i + 1}`}
                disabled={emUso || classes.length === 1}
                onClick={() => setClasses(classes.filter((x) => x.id !== classe.id))}
              >
                <Trash2Icon />
              </Button>
            </div>
          );
        })}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="self-start"
          onClick={() => setClasses([...classes, { id: crypto.randomUUID(), de: null, nome: "" }])}
        >
          <PlusIcon data-icon="inline-start" />
          Classe
        </Button>
        <p className="text-xs text-muted-foreground">
          Uma classe com ativos muda de nome, mas não pode ser excluída. As metas ficam em Investimentos, no perfil
          Kauan.
        </p>
      </fieldset>
      <Rodape acao={acao} />
      {c && (
        <div className="flex flex-col gap-3 border-t pt-4">
          {comOperacoes.length > 0 ? (
            <p className="text-muted-foreground">
              Para excluir a corretora, exclua antes as compras e vendas de: {comOperacoes.join(", ")}.
            </p>
          ) : (
            <p className="text-muted-foreground">A corretora sai da carteira, com as classes e as metas dela.</p>
          )}
          {ativos.length > 0 && comOperacoes.length === 0 && (
            <Label className="items-start leading-normal font-normal">
              <Checkbox checked={confirmado} onCheckedChange={setConfirmado} />
              <span>
                Excluir também {ativos.length === 1 ? "o ativo dela" : `os ${ativos.length} ativos dela`}
                <span className="block text-xs text-muted-foreground">
                  {ativos.map((a) => a.nome).join(", ")}. O histórico de preços vai junto, e não dá para desfazer.
                </span>
              </span>
            </Label>
          )}
          <Button
            type="button"
            variant="destructive"
            disabled={acao.pendente || comOperacoes.length > 0 || (ativos.length > 0 && !confirmado)}
            onClick={() => acao.executar(() => excluirInstituicao(c.id, confirmado), onFechar)}
          >
            Excluir corretora
          </Button>
        </div>
      )}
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
        rotulo={`Preço por unidade (${a.simbolo})`}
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

type MoedaDaVisao = VisaoDosInvestimentos["moedas"][number];
const completa = (data: string) => formatarData(data, { day: "2-digit", month: "2-digit", year: "numeric" });

export function ListaDeMoedas({
  visao: { moedas },
  onAbrir,
}: {
  visao: VisaoDosInvestimentos;
  onAbrir: (id: string | null) => void;
}) {
  return (
    <div className="flex flex-col gap-4 p-4">
      <ul className="flex flex-col gap-2">
        {moedas.map((m) => (
          <li key={m.id}>
            <Button
              variant="outline"
              className="h-auto w-full flex-col items-start gap-0.5 py-2 text-left whitespace-normal tabular-nums"
              onClick={() => onAbrir(m.id)}
            >
              <span className="wrap-anywhere">
                {m.nome} ({m.simbolo})
              </span>
              <span className="text-xs font-normal text-muted-foreground">
                R$ {formatarDecimal(paraEscala(m.taxa), 2)}
                {m.cambios.length > 0 ? `, cotação de ${completa(m.cambios[0].data)}` : ", cotação sem data"}
              </span>
            </Button>
          </li>
        ))}
      </ul>
      <Button className="self-start" onClick={() => onAbrir(null)}>
        <PlusIcon data-icon="inline-start" />
        Nova moeda
      </Button>
    </div>
  );
}

/** Os campos de uma cotação, digitada ou trazida do Banco Central. */
function useCotacao(taxaInicial: string, hoje: string, acao: ReturnType<typeof useAcao>) {
  const [taxa, setTaxa] = useState(taxaInicial);
  const [data, setData] = useState(hoje);

  function buscar(moeda: string) {
    if (!/^[A-Z]{3}$/.test(moeda)) return acao.setErro("Informe o código da moeda, com três letras.");
    acao.executar(async () => {
      const cotacao = await buscarCotacao(moeda);
      if (typeof cotacao === "string") return cotacao;
      setTaxa(formatarDecimal(cotacao.taxa, 2));
      setData(cotacao.data);
      return null;
    });
  }
  /** A cotação pronta, ou a mensagem do que falta. */
  function ler() {
    const lida = lerDecimal(taxa);
    return lida === null ? "Informe a cotação em reais, como 5,43." : { data, taxa: lida };
  }
  return { taxa, setTaxa, data, setData, buscar, ler, hoje, pendente: acao.pendente };
}

function CamposDaCotacao({ cotacao: c, moeda }: { cotacao: ReturnType<typeof useCotacao>; moeda: string }) {
  return (
    <>
      <Campo rotulo="Cotação (R$)" required inputMode="decimal" valor={c.taxa} onMudar={c.setTaxa} />
      <CampoData
        rotulo="Data"
        required
        max={c.hoje}
        ajuda="Vale até a próxima data informada. A mesma data substitui o valor."
        valor={c.data}
        onMudar={c.setData}
      />
      <Button type="button" variant="outline" disabled={c.pendente} onClick={() => c.buscar(moeda)}>
        Buscar no Banco Central
      </Button>
      <p className="text-xs text-muted-foreground">Traz a última cotação de venda (PTAX). Confira e salve.</p>
    </>
  );
}

export function FormNovaMoeda({ hoje, onFechar }: { hoje: string; onFechar: () => void }) {
  const acao = useAcao();
  const [dados, setDados] = useState({ id: "", nome: "", simbolo: "" });
  const cotacao = useCotacao("", hoje, acao);

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    const lida = cotacao.ler();
    if (typeof lida === "string") return acao.setErro(lida);
    acao.executar(() => salvarMoeda(dados, lida), onFechar);
  }
  return (
    <form className={FORM} onSubmit={salvar}>
      <Campo
        rotulo="Código"
        placeholder="GBP"
        required
        pattern="[A-Z]{3}"
        maxLength={3}
        ajuda="As três letras da moeda, como GBP para libra. Não muda depois."
        valor={dados.id}
        onMudar={(id) => setDados({ ...dados, id: id.toUpperCase() })}
      />
      <CamposDaMoeda dados={dados} onMudar={(m) => setDados({ ...dados, ...m })} />
      <CamposDaCotacao cotacao={cotacao} moeda={dados.id} />
      <Rodape acao={acao} />
    </form>
  );
}

type NomeDaMoeda = Pick<MoedaDaVisao, "nome" | "simbolo">;

function CamposDaMoeda({ dados, onMudar }: { dados: NomeDaMoeda; onMudar: (m: Partial<NomeDaMoeda>) => void }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <Campo
        rotulo="Nome"
        required
        pattern=".*\S.*"
        maxLength={300}
        valor={dados.nome}
        onMudar={(nome) => onMudar({ nome })}
      />
      <Campo
        rotulo="Símbolo"
        required
        pattern=".*\S.*"
        maxLength={10}
        valor={dados.simbolo}
        onMudar={(simbolo) => onMudar({ simbolo })}
      />
    </div>
  );
}

export function FormMoeda({ moeda: m, hoje, onFechar }: { moeda: MoedaDaVisao; hoje: string; onFechar: () => void }) {
  const daCotacao = useAcao();
  const doNome = useAcao();
  const cotacao = useCotacao(formatarDecimal(paraEscala(m.taxa), 2), hoje, daCotacao);
  const [dados, setDados] = useState<NomeDaMoeda>({ nome: m.nome, simbolo: m.simbolo });

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    const lida = cotacao.ler();
    if (typeof lida === "string") return daCotacao.setErro(lida);
    daCotacao.executar(() => salvarCambio(m.id, lida));
  }
  return (
    <>
      <form className={FORM} onSubmit={salvar}>
        <CamposDaCotacao cotacao={cotacao} moeda={m.id} />
        <Rodape acao={daCotacao} salvar="Salvar cotação" />
      </form>
      {m.cambios.length > 0 && (
        <ul aria-label="Cotações informadas" className="divide-y border-y text-sm tabular-nums">
          {m.cambios.map((c) => (
            <li key={c.id} className="flex items-center gap-3 py-2 pr-3 pl-4">
              <span className="flex-1">{completa(c.data)}</span>
              <span>{formatarDecimal(c.taxa, 2)}</span>
              {m.cambios.length > 1 && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  title="Excluir"
                  aria-label={`Excluir a cotação de ${completa(c.data)}`}
                  disabled={daCotacao.pendente}
                  onClick={() => daCotacao.executar(() => excluirCambio(c.id))}
                >
                  <Trash2Icon />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <form
        className={FORM}
        onSubmit={(e) => {
          e.preventDefault();
          doNome.executar(() => salvarMoeda({ id: m.id, ...dados }, null), onFechar);
        }}
      >
        <CamposDaMoeda dados={dados} onMudar={(mudanca) => setDados({ ...dados, ...mudanca })} />
        <Rodape
          acao={doNome}
          salvar="Salvar nome e símbolo"
          onExcluir={() => doNome.executar(() => excluirMoeda(m.id), onFechar)}
          avisoAoExcluir="A moeda sai com todas as cotações dela. Só é possível se nenhuma corretora e nenhum ativo a usa."
          excluir="Excluir moeda"
        />
      </form>
    </>
  );
}

export function FormAtivo({
  ativo: a,
  moedas,
  onFechar,
}: {
  ativo: AtivoDaCarteira;
  moedas: Moeda[];
  onFechar: () => void;
}) {
  const acao = useAcao();
  const [dados, setDados] = useState<Classificacao>({ tipo: a.tipo, vencimento: a.vencimento });
  const [moeda, setMoeda] = useState(a.moeda);
  return (
    <form
      className={FORM}
      onSubmit={(e) => {
        e.preventDefault();
        acao.executar(() => classificarAtivo(a.id, { ...dados, moeda }), onFechar);
      }}
    >
      <CamposDaClassificacao dados={dados} onMudar={setDados} />
      {a.temOperacoes ? (
        <p className="text-muted-foreground">
          Moeda: {acharMoeda(moedas, a.moeda).nome}. Para trocar, exclua antes as compras e vendas deste ativo.
        </p>
      ) : (
        <CampoMoeda moedas={moedas} valor={moeda} onEscolher={setMoeda} />
      )}
      {moeda !== a.moeda && (
        <p className="text-atencao-foreground" aria-live="polite">
          Os preços não são convertidos: {formatarDecimal(a.preco, 2)} passa a valer em{" "}
          {acharMoeda(moedas, moeda).simbolo}.
        </p>
      )}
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
