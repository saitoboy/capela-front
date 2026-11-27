import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  GraduationCap,
  Lock,
  RefreshCw,
  TriangleAlert,
} from 'lucide-react';
import { api, ApiError } from '../api/client';
import type { AvaSessao, SincronizacaoAva, Semestre } from '../api/types';
import Button from '../components/Button';
import Card from '../components/Card';
import Input from '../components/Input';
import { dataCurta, periodoCurto } from '../lib/format';

/**
 * AVA da faculdade: conexão individual ao portal (JACAD + Brightspace) e a
 * sincronização das capelas. A sessão nasce no login do app (a senha que o
 * usuário digita lá é a senha do portal) — aqui é o caminho de reconexão
 * quando ela expira, e o lugar de disparar o diff que cria as capelas que
 * só existem no AVA.
 */
export default function AdminAva() {
  const navigate = useNavigate();

  // ── Conexão ──────────────────────────────────────────────────────────────────
  const [status, setStatus] = useState<AvaSessao | null>(null);
  const [conectando, setConectando] = useState(false);
  const [abrirConexao, setAbrirConexao] = useState(false);
  const [cLogin, setCLogin] = useState('');
  const [cSenha, setCSenha] = useState('');
  const [erroConexao, setErroConexao] = useState('');
  const [avisoReconexao, setAvisoReconexao] = useState('');

  // ── Sincronização ────────────────────────────────────────────────────────────
  const [semestres, setSemestres] = useState<Semestre[]>([]);
  const [semestreId, setSemestreId] = useState('');
  const [sincronizando, setSincronizando] = useState(false);
  const [resultado, setResultado] = useState<SincronizacaoAva | null>(null);
  const [erroSync, setErroSync] = useState('');

  const carregarStatus = useCallback(async () => {
    try {
      const s = await api<AvaSessao>('/ava/conectar');
      setStatus(s);
      // Desconectado já abre o form — é a única coisa que resolve por aqui.
      if (!s.conectado) setAbrirConexao(true);
    } catch (e) {
      setErroConexao((e as Error).message);
    }
  }, []);

  useEffect(() => {
    void carregarStatus();
    api<Semestre[]>('/semestre')
      .then((lista) => {
        setSemestres(lista);
        const ativo = lista.find((s) => s.ativo) ?? lista[0];
        if (ativo) setSemestreId(ativo.id);
      })
      .catch((e) => setErroSync((e as Error).message));
  }, [carregarStatus]);

  async function conectar(evento: React.FormEvent) {
    evento.preventDefault();
    setConectando(true);
    setErroConexao('');

    try {
      await api<AvaSessao>('/ava/conectar', {
        metodo: 'POST',
        corpo: {
          senha: cSenha,
          login: cLogin.trim() || undefined,
        },
      });
      setCSenha('');
      setCLogin('');
      setAbrirConexao(false);
      setAvisoReconexao('');
      await carregarStatus();
    } catch (e) {
      setErroConexao((e as Error).message);
    } finally {
      setConectando(false);
    }
  }

  async function desconectar() {
    try {
      await api<void>('/ava/conectar', { metodo: 'DELETE' });
      setResultado(null);
      await carregarStatus();
    } catch (e) {
      setErroConexao((e as Error).message);
    }
  }

  /** 401 = sessão do portal expirou — abrir o form de reconexão com a explicação. */
  function falhouSessao(e: unknown): boolean {
    if (e instanceof ApiError && e.status === 401) {
      setAbrirConexao(true);
      setAvisoReconexao(e.message);
      return true;
    }
    return false;
  }

  async function sincronizar() {
    setSincronizando(true);
    setErroSync('');
    setResultado(null);

    try {
      const r = await api<SincronizacaoAva>('/capela/sincronizar-ava', {
        metodo: 'POST',
        corpo: { semestreId },
      });
      setResultado(r);
    } catch (e) {
      if (!falhouSessao(e)) setErroSync((e as Error).message);
    } finally {
      setSincronizando(false);
    }
  }

  // ── Render ──────────────────────────────────────────────────────────────────

  const semestre = semestres.find((s) => s.id === semestreId);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="flex items-center gap-2 text-xl font-semibold">
        <GraduationCap size={20} className="text-lime" />
        AVA da faculdade
      </h1>

      {/* ── Conexão do portal ── */}
      <Card className="flex flex-col gap-2">
        <p className="font-semibold">Portal do aluno</p>

        {status === null ? (
          <p className="text-sm text-muted">verificando…</p>
        ) : status.conectado ? (
          <>
            <p className="text-sm">
              <span className="text-lime">● Conectado</span>
              {status.conectadoEm && (
                <span className="text-muted">
                  {' '}
                  desde {dataCurta(status.conectadoEm)}
                </span>
              )}
            </p>
            <p className="text-sm text-muted">
              A senha do portal nunca fica salva — só a sessão, cifrada. Se
              expirar, reconecte aqui com a senha do AVA.
            </p>
            <button
              type="button"
              onClick={() => void desconectar()}
              className="w-fit px-0 text-xs text-muted underline-offset-2 hover:text-danger hover:underline"
            >
              Desconectar
            </button>
          </>
        ) : (
          <p className="text-sm text-amber">
            ● Não conectado — conecte para sincronizar
          </p>
        )}

        {avisoReconexao && (
          <div className="flex gap-2 rounded-btn border border-amber/40 bg-amber/5 p-3">
            <TriangleAlert size={16} className="mt-0.5 shrink-0 text-amber" />
            <p className="text-sm text-muted">{avisoReconexao}</p>
          </div>
        )}

        {/* Form de conexão/reconexão. A senha vai no POST e morre na memória. */}
        {abrirConexao && (
          <form onSubmit={conectar} className="mt-1 flex flex-col gap-3 border-t border-line pt-3">
            <p className="text-xs tracking-widest text-muted">
              CONECTAR O PORTAL
            </p>
            <Input
              label="Login do portal (opcional)"
              placeholder="CPF, RA ou e-mail do JACAD — deixe vazio para tentar o RA do app"
              value={cLogin}
              onChange={(e) => setCLogin(e.target.value)}
            />
            <Input
              label="Senha do portal"
              type="password"
              autoComplete="current-password"
              placeholder="a mesma que você usa no AVA"
              value={cSenha}
              onChange={(e) => setCSenha(e.target.value)}
              required
            />

            {erroConexao && <p className="text-sm text-danger">{erroConexao}</p>}

            <div className="flex gap-2">
              {/* type="submit": o default do Button é "button" — sem isto o
                  Enter/clique não envia o form e o "Conectar" fica morto. */}
              <Button
                type="submit"
                className="px-5 py-2 text-sm"
                loading={conectando}
                disabled={!cSenha}
                icone={<ArrowRight size={16} />}
              >
                Conectar
              </Button>
              {status?.conectado && (
                <Button
                  variante="ghost"
                  className="w-auto px-5 py-2 text-sm"
                  onClick={() => setAbrirConexao(false)}
                >
                  Cancelar
                </Button>
              )}
            </div>
          </form>
        )}

        {!abrirConexao && erroConexao && (
          <p className="text-sm text-danger">{erroConexao}</p>
        )}
      </Card>

      {/* ── Sincronização ── */}
      <Card className="flex flex-col gap-3">
        <p className="font-semibold">Sincronizar capelas</p>

        <div className="flex flex-col gap-1.5">
          <span className="text-sm text-muted">Semestre</span>
          <select
            value={semestreId}
            onChange={(e) => {
              setSemestreId(e.target.value);
              setResultado(null);
            }}
            className="rounded-btn border border-line bg-surface px-3 py-3 text-base focus:border-lime focus:outline-none"
          >
            {semestres.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label} {s.ativo ? '(ativo)' : ''}
              </option>
            ))}
          </select>
        </div>

        <p className="text-sm text-muted">
          Lê as capelas da unidade "Capelas" no AVA e cria no app as que só
          existem lá (cruzando por data). Nada é apagado — o que está no app e
          não está no AVA vem listado no final.
        </p>

        {erroSync && <p className="text-sm text-danger">{erroSync}</p>}

        <Button
          loading={sincronizando}
          disabled={!semestreId || status?.conectado === false}
          onClick={() => void sincronizar()}
          icone={<RefreshCw size={16} />}
        >
          Sincronizar
        </Button>
      </Card>

      {/* ── Resultado do diff ── */}
      {resultado && (
        <>
          <Card className="flex flex-col gap-3">
            <StatusAva resultado={resultado} />

            {resultado.criadas.length > 0 && (
              <div className="flex flex-col divide-y divide-line">
                {resultado.criadas.map((c) => (
                  <span key={c.id} className="flex items-center gap-2 py-2 text-sm">
                    <CalendarDays size={14} className="shrink-0 text-lime" />
                    <span className="font-mono text-xs text-muted">
                      {c.dataISO}
                    </span>
                    <span className="truncate">{c.titulo}</span>
                  </span>
                ))}
              </div>
            )}

            <Button onClick={() => navigate('/capelas')} icone={<ArrowRight size={16} />}>
              Ver as capelas
            </Button>
          </Card>

          {/* Diff inverso, só informativo: o AVA pode listar de menos também. */}
          {resultado.soNoApp.length > 0 && (
            <div className="flex gap-2 rounded-card border border-amber/40 bg-amber/5 p-3">
              <TriangleAlert size={16} className="mt-0.5 shrink-0 text-amber" />
              <p className="text-sm text-muted">
                {resultado.soNoApp.length} capela(s) que estão no app e o AVA não
                lista: {resultado.soNoApp.join(', ')}
              </p>
            </div>
          )}
        </>
      )}

      {semestre && (
        <p className="pt-2 text-center text-xs text-muted">
          Período do semestre: {periodoCurto(semestre.publishedAfter, semestre.publishedBefore)}
          <br />
          Unidade fixada no servidor (AVA_ORG_UNIT/AVA_UNIT do .env).
          <Lock size={10} className="mx-0.5 inline" />
        </p>
      )}
    </div>
  );
}

function StatusAva({ resultado }: { resultado: SincronizacaoAva }) {
  return (
    <div className="grid grid-cols-3 gap-2 text-center">
      {[
        ['no AVA', resultado.totalAva],
        ['já existiam', resultado.jaExistiam],
        ['criadas', resultado.criadas.length],
      ].map(([rotulo, valor]) => (
        <div key={rotulo as string}>
          <p className="text-2xl font-semibold text-lime">{valor}</p>
          <p className="text-xs text-muted">{rotulo}</p>
        </div>
      ))}
    </div>
  );
}
