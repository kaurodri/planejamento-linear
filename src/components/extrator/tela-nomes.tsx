"use client";

import { useEffect, useState } from "react";
import { CheckIcon, SearchIcon, XIcon } from "lucide-react";

import { AtualizarBase } from "@/components/extrator/atualizar-base";
import { GrupoDeNomesItem } from "@/components/extrator/grupo-de-nomes";
import { PreviaDaMudanca, Repeticoes } from "@/components/extrator/previa-da-mudanca";
import { Figuras } from "@/components/figuras";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  contarLancamentos,
  type EstadoExtrator,
  type GrupoDeNomes,
  type ListaDeNomes,
  type MudancaDeNomes,
  type PreviaDeNomes,
  type SugestaoDeNome,
} from "@/lib/extrator";

const API = "/api/extrator/nomes";
const MAXIMO_NA_TELA = 100;
const ORIGEM: Record<SugestaoDeNome["camada"], string> = {
  texto: "texto parecido",
  vetores: "significado parecido",
  modelo: "sugestão do Ollama",
};

const semAcento = (texto: string) =>
  texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

type Pendente = { mudanca: MudancaDeNomes; titulo: string; previa: PreviaDeNomes };

export function TelaNomes({
  inicial,
  andamentoInicial,
}: {
  inicial: ListaDeNomes;
  andamentoInicial: EstadoExtrator["andamento"];
}) {
  const [lista, setLista] = useState(inicial);
  const [andamento, setAndamento] = useState(andamentoInicial);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [pendente, setPendente] = useState<Pendente | null>(null);
  const [marcados, setMarcados] = useState<string[]>([]);
  const [nome, setNome] = useState("");
  const [filtro, setFiltro] = useState("");
  const rodando = andamento !== null;
  const bloqueado = ocupado || rodando;

  // A busca segue no servidor mesmo que a tela seja fechada; aqui só se acompanha.
  useEffect(() => {
    if (!rodando) return;
    const relogio = setInterval(async () => {
      try {
        const estado: EstadoExtrator = await (await fetch("/api/extrator")).json();
        if (!estado.andamento) {
          setLista(await (await fetch(API)).json());
          setErro(estado.erro);
        }
        setAndamento(estado.andamento);
      } catch {
        // Servidor reiniciando: tenta de novo na próxima volta.
      }
    }, 1500);
    return () => clearInterval(relogio);
  }, [rodando]);

  async function pedir<T>(opcoes: RequestInit): Promise<T | null> {
    setErro(null);
    setOcupado(true);
    try {
      const resposta = await fetch(API, opcoes);
      const corpo = await resposta.json();
      if (resposta.ok) return corpo;
      setErro(corpo.erro);
    } catch {
      setErro("Não foi possível falar com o servidor.");
    } finally {
      setOcupado(false);
    }
    return null;
  }

  const enviar = <T,>(mudanca: MudancaDeNomes, aplicar: boolean) =>
    pedir<T>({ method: "POST", body: JSON.stringify({ acao: "mudar", mudanca, aplicar }) });

  async function prever(titulo: string, mudanca: MudancaDeNomes) {
    const previa = await enviar<PreviaDeNomes>(mudanca, false);
    if (previa) setPendente({ titulo, mudanca, previa });
  }

  async function aplicar(mudanca: MudancaDeNomes) {
    const nova = await enviar<ListaDeNomes>(mudanca, true);
    if (!nova) return;
    setLista(nova);
    setPendente(null);
    setMarcados([]);
    setNome("");
  }

  async function categorizar(grupo: GrupoDeNomes, categoria: string | null) {
    const nova = await enviar<ListaDeNomes>({ tipo: "categorizar", chaves: [grupo.chave], categoria }, true);
    if (nova) setLista(nova);
  }

  async function procurar() {
    const estado = await pedir<EstadoExtrator>({ method: "PUT" });
    if (!estado) return;
    setAndamento(estado.andamento);
    setErro(estado.erro);
  }

  function marcar(grupo: GrupoDeNomes, marcado: boolean) {
    const novos = marcado ? [...marcados, grupo.chave] : marcados.filter((c) => c !== grupo.chave);
    setMarcados(novos);
    // O primeiro marcado dá o nome inicial.
    if (marcado && marcados.length === 0) setNome(grupo.nome);
    if (novos.length === 0) setNome("");
  }

  function nomear(grupos: GrupoDeNomes[], digitado: string) {
    const novo = digitado.trim();
    void prever(
      grupos.length > 1 ? `Juntar ${grupos.length} nomes em “${novo}”` : `Mudar para “${novo}”`,
      {
        tipo: "nomear",
        nome: novo,
        chaves: grupos.flatMap((g) => g.chaves),
        descricoes: grupos.flatMap((g) => g.avulsas),
      },
    );
  }

  const busca = semAcento(filtro);
  const encontrados = lista.grupos.filter(
    (g) =>
      marcados.includes(g.chave) ||
      semAcento([g.nome, ...g.descricoes.map((d) => d.texto)].join(" ")).includes(busca),
  );
  const visiveis = encontrados.slice(0, MAXIMO_NA_TELA);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 px-4 py-6 lg:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Nomes dos estabelecimentos</h1>
          <p className="text-sm text-muted-foreground">
            Lançamentos com o mesmo nome são comparados na busca por duplicatas.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {lista.grupos.length > 0 && (
            <Button variant="outline" disabled={bloqueado} onClick={procurar}>
              <SearchIcon data-icon="inline-start" />
              Procurar nomes parecidos
            </Button>
          )}
          <AtualizarBase bloqueado={bloqueado} />
        </div>
      </div>

      <div role="status" className="text-sm empty:hidden">
        {bloqueado && (
          <p className="rounded-lg bg-muted px-3 py-2">
            {andamento?.etapa ?? "Conferindo os lançamentos"}...
          </p>
        )}
      </div>
      {erro && (
        <p role="alert" className="rounded-lg bg-negativo px-3 py-2 text-sm text-negativo-foreground">
          {erro}
        </p>
      )}

      {lista.grupos.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nenhum lançamento ainda. Envie um PDF ou um CSV na tela Extrator.
        </p>
      ) : (
        <Figuras
          itens={[
            { rotulo: "Nomes", valor: lista.grupos.length },
            { rotulo: "Lançamentos já conhecidos", valor: lista.camadas.dicionario },
            { rotulo: "Lançamentos só com limpeza", valor: lista.camadas.limpeza },
            { rotulo: "Repetidos entre arquivos", valor: lista.repeticoes_total },
          ]}
        />
      )}

      {lista.desatualizados > 0 && !pendente && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted px-3 py-2 text-sm">
          <p>As regras mudaram e o nome antigo ainda está em{" "}
            {contarLancamentos(lista.desatualizados)}.</p>
          <Button
            size="sm"
            variant="outline"
            disabled={bloqueado}
            onClick={() => prever("Aplicar as regras atuais", { tipo: "refazer" })}
          >
            Ver o que muda
          </Button>
        </div>
      )}

      {pendente && (
        <PreviaDaMudanca
          titulo={pendente.titulo}
          previa={pendente.previa}
          bloqueado={bloqueado}
          onAplicar={() => aplicar(pendente.mudanca)}
          onCancelar={() => setPendente(null)}
        />
      )}

      {lista.avisos.length > 0 && (
        <ul className="list-disc pl-5 text-sm text-muted-foreground">
          {lista.avisos.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      )}

      {lista.sugestoes.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Sugestões</CardTitle>
            <CardDescription>Só valem depois de aceitas.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y text-sm">
              {lista.sugestoes.map((s) => (
                <li key={s.chave} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="min-w-0 wrap-anywhere">
                    <p>
                      {s.chave} é <span className="font-medium">{s.nome}</span>?
                    </p>
                    <p className="text-muted-foreground">
                      {contarLancamentos(s.vezes)}, {ORIGEM[s.camada]}
                      {s.camada !== "modelo" && ` (${Math.round(s.confianca * 100)}%)`}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={bloqueado}
                      onClick={() =>
                        prever(`Juntar ${s.chave} a “${s.nome}”`, {
                          tipo: "nomear",
                          chaves: [s.chave],
                          nome: s.nome,
                        })
                      }
                    >
                      <CheckIcon data-icon="inline-start" />
                      Aceitar
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={bloqueado}
                      onClick={() => aplicar({ tipo: "recusar", chaves: [s.chave], nome: s.nome })}
                    >
                      <XIcon data-icon="inline-start" />
                      Recusar
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {lista.grupos.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Nomes</CardTitle>
            <CardDescription>
              O nome e a categoria que você escolher valem para as próximas extrações. Para levar os dois ao
              que já foi enviado, use Atualizar base. Marque vários para juntar em um só.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <Input
              type="search"
              aria-label="Filtrar nomes"
              placeholder="Filtrar"
              className="max-w-xs"
              value={filtro}
              onChange={(e) => setFiltro(e.target.value)}
            />
            {marcados.length > 0 && (
              <form
                className="flex flex-wrap items-center gap-2 rounded-lg bg-muted p-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  nomear(
                    lista.grupos.filter((g) => marcados.includes(g.chave)),
                    nome,
                  );
                }}
              >
                <Input
                  aria-label="Nome novo"
                  className="max-w-xs bg-background"
                  maxLength={80}
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                />
                <Button type="submit" disabled={bloqueado || !nome.trim()}>
                  {marcados.length > 1 ? `Juntar ${marcados.length} nomes` : "Renomear"}
                </Button>
              </form>
            )}
            <ul className="divide-y text-sm">
              {visiveis.map((g) => (
                <GrupoDeNomesItem
                  key={g.chave}
                  grupo={g}
                  marcado={marcados.includes(g.chave)}
                  bloqueado={bloqueado}
                  onMarcar={(m) => marcar(g, m)}
                  onRenomear={(novo) => nomear([g], novo)}
                  onSeparar={(d) => prever(`Separar “${d}”`, { tipo: "separar", descricoes: [d] })}
                  onCategorizar={(c) => categorizar(g, c)}
                />
              ))}
            </ul>
            {visiveis.length < encontrados.length && (
              <p className="text-sm text-muted-foreground">
                Mostrando {visiveis.length} de {encontrados.length}. Use o filtro para ver os outros.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {lista.repeticoes.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Repetidos entre arquivos</CardTitle>
            <CardDescription>
              Mesma data, valor e nome. Continuam no consolidado até você excluir ou desfazer um dos arquivos.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Repeticoes itens={lista.repeticoes} total={lista.repeticoes_total} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
