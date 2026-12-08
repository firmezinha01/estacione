import React, { useState, useMemo } from 'react';
import {
  FileText,
  Download,
  Search,
  Filter,
  Printer,
  Calendar,
  DollarSign,
  Car,
  Clock,
  Building2,
  ArrowRightCircle,
  TrendingUp,
  Trash2,
} from 'lucide-react';
import { useParking } from '../../context/ParkingContext';
import { Entry } from '../../types/parking';
import { formatBRL, formatDateTime, formatDurationMinutes } from '../../utils/formatters';
import { exportEntriesToCsv } from '../../services/exportCsv';

interface ReportsPageProps {
  onSelectEntryForPrint: (entry: Entry, isReceipt: boolean) => void;
}

export const ReportsPage: React.FC<ReportsPageProps> = ({ onSelectEntryForPrint }) => {
  const { entries, units, selectedUnitId, deleteEntry, currentUser } = useParking();
  const isAdmin = currentUser.role === 'admin';
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<'today' | '7days' | 'month' | 'all'>('all');
  const [unitFilter, setUnitFilter] = useState<string>(() => selectedUnitId || 'all');

  // Filter entries by Date, Status, Search and Unit
  const filteredEntries = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = startOfToday - 7 * 86400000;
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    return entries.filter(e => {
      // Unit filter
      if (unitFilter !== 'all') {
        const matchesUnit =
          e.unidade_id === unitFilter ||
          (!e.unidade_id && units[0]?.id === unitFilter);
        if (!matchesUnit) return false;
      }

      const entryTime = new Date(e.horario_entrada).getTime();

      // Date filter
      if (dateFilter === 'today' && entryTime < startOfToday) return false;
      if (dateFilter === '7days' && entryTime < sevenDaysAgo) return false;
      if (dateFilter === 'month' && entryTime < startOfMonth) return false;

      // Status filter
      if (statusFilter !== 'all' && e.status !== statusFilter) return false;

      // Search term
      if (searchTerm) {
        const term = searchTerm.toLowerCase();
        const plate = e.vehicle?.placa?.toLowerCase() || '';
        const ticket = e.label?.codigo_unico?.toLowerCase() || '';
        const customer = e.vehicle?.cliente?.nome?.toLowerCase() || '';
        const model = e.vehicle?.modelo?.toLowerCase() || '';
        const unitName = e.unidade_nome?.toLowerCase() || '';
        const obs = e.observacoes?.toLowerCase() || '';
        if (
          !plate.includes(term) &&
          !ticket.includes(term) &&
          !customer.includes(term) &&
          !model.includes(term) &&
          !unitName.includes(term) &&
          !obs.includes(term)
        ) {
          return false;
        }
      }

      return true;
    });
  }, [entries, searchTerm, statusFilter, dateFilter, unitFilter, units]);

  // Aggregate stats for filtered list
  const totalSomaTodosTickets = useMemo(() => {
    return filteredEntries.reduce((acc, curr) => {
      const val = curr.valor_total || curr.tarifa_calculada || curr.payment?.valor || 0;
      return acc + val;
    }, 0);
  }, [filteredEntries]);

  const totalReceita = useMemo(() => {
    return filteredEntries
      .filter(e => e.status === 'pago')
      .reduce(
        (acc, curr) =>
          acc + (curr.payment?.valor || curr.valor_total || curr.tarifa_calculada || 0),
        0
      );
  }, [filteredEntries]);

  const totalEmAberto = useMemo(() => {
    return filteredEntries
      .filter(e => e.status === 'ativo')
      .reduce((acc, curr) => acc + (curr.valor_total || curr.tarifa_calculada || 0), 0);
  }, [filteredEntries]);

  // Unit-by-unit comparative performance breakdown
  const unitBreakdown = useMemo(() => {
    return units.map(unit => {
      const unitEntries = entries.filter(e => {
        const matches = e.unidade_id === unit.id || (!e.unidade_id && unit.id === units[0]?.id);
        return matches;
      });

      const somaGeral = unitEntries.reduce(
        (acc, curr) => acc + (curr.valor_total || curr.tarifa_calculada || curr.payment?.valor || 0),
        0
      );
      const pago = unitEntries
        .filter(e => e.status === 'pago')
        .reduce(
          (acc, curr) =>
            acc + (curr.payment?.valor || curr.valor_total || curr.tarifa_calculada || 0),
          0
        );
      const emAberto = unitEntries
        .filter(e => e.status === 'ativo')
        .reduce((acc, curr) => acc + (curr.valor_total || curr.tarifa_calculada || 0), 0);

      return {
        unit,
        totalTickets: unitEntries.length,
        pago,
        emAberto,
        somaGeral,
      };
    });
  }, [units, entries]);

  const handleExportCsv = () => {
    const unitLabel = unitFilter === 'all' ? 'todas-unidades' : `unidade-${unitFilter}`;
    exportEntriesToCsv(filteredEntries, `relatorio-estacionamento-${unitLabel}-${dateFilter}.csv`);
  };

  const handleDeleteEntry = (entry: Entry) => {
    if (!isAdmin) {
      alert('Acesso Restrito: Apenas administradores com acesso total podem excluir estadias.');
      return;
    }
    const ticketCode = entry.label?.codigo_unico || entry.id.substring(0, 8).toUpperCase();
    const plate = entry.vehicle?.placa || 'Sem Placa';
    if (
      window.confirm(
        `Tem certeza que deseja EXCLUIR permanentemente a estadia do veículo "${plate}" (Ticket: ${ticketCode})?\n\nEsta ação apagará permanentemente o histórico da estadia, faturamento e ticket correspondente.`
      )
    ) {
      deleteEntry(entry.id);
    }
  };

  const activeUnitObj = units.find(u => u.id === unitFilter);

  return (
    <div className="space-y-5">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-slate-900/80 border border-slate-800 p-4 rounded-2xl shadow-lg">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
            <span>Relatórios & Histórico de Estadias</span>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-400 font-mono font-semibold border border-blue-500/30">
              {filteredEntries.length} registros
            </span>
            {activeUnitObj && (
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300 font-semibold border border-purple-500/30 flex items-center gap-1">
                <Building2 className="w-3 h-3" />
                {activeUnitObj.nome}
              </span>
            )}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Relatórios financeiros e operacionais consolidados e separados por unidade
          </p>
        </div>

        <button
          onClick={handleExportCsv}
          className="flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs transition-all shadow active:scale-95"
        >
          <Download className="w-4 h-4" />
          <span>Exportar CSV Excel</span>
        </button>
      </div>

      {/* Unit Selector Filter Bar */}
      <div className="bg-slate-900/90 border border-slate-800 p-3 rounded-2xl flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <Building2 className="w-4 h-4 text-purple-400" />
          <span className="text-xs font-bold text-white uppercase tracking-wider">
            Filtrar por Unidade:
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <button
            onClick={() => setUnitFilter('all')}
            className={`px-3 py-1.5 rounded-xl font-semibold transition-all ${
              unitFilter === 'all'
                ? 'bg-purple-600 text-white shadow-md shadow-purple-600/30'
                : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
            }`}
          >
            🏢 Todas as Unidades
          </button>
          {units.map(unit => (
            <button
              key={unit.id}
              onClick={() => setUnitFilter(unit.id)}
              className={`px-3 py-1.5 rounded-xl font-semibold transition-all flex items-center gap-1.5 ${
                unitFilter === unit.id
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                  : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
              }`}
            >
              <span>📍 {unit.nome}</span>
              {unit.codigo && (
                <span className="text-[10px] opacity-75 font-mono">({unit.codigo})</span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Summary KPI Pills */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-slate-900/90 border border-emerald-500/30 rounded-xl p-3.5 flex items-center justify-between shadow-lg shadow-emerald-950/20">
          <div>
            <span className="text-emerald-400 text-xs font-semibold block uppercase">
              Soma Total dos Tickets
            </span>
            <span className="text-xl font-mono font-black text-emerald-400">
              {formatBRL(totalSomaTodosTickets)}
            </span>
            {activeUnitObj && (
              <span className="text-[10px] text-slate-400 block mt-0.5 truncate">
                {activeUnitObj.nome}
              </span>
            )}
          </div>
          <div className="p-2 bg-emerald-600/20 text-emerald-400 rounded-lg">
            <DollarSign className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 flex items-center justify-between">
          <div>
            <span className="text-slate-400 text-xs block">Receita Paga (Baixados)</span>
            <span className="text-xl font-mono font-black text-white">
              {formatBRL(totalReceita)}
            </span>
            <span className="text-[10px] text-emerald-400 block mt-0.5">
              {filteredEntries.filter(e => e.status === 'pago').length} tickets quitados
            </span>
          </div>
          <div className="p-2 bg-blue-600/20 text-blue-400 rounded-lg">
            <DollarSign className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 flex items-center justify-between">
          <div>
            <span className="text-slate-400 text-xs block">Em Aberto no Pátio</span>
            <span className="text-xl font-mono font-black text-amber-400">
              {formatBRL(totalEmAberto)}
            </span>
            <span className="text-[10px] text-amber-400 block mt-0.5">
              {filteredEntries.filter(e => e.status === 'ativo').length} veículos no pátio
            </span>
          </div>
          <div className="p-2 bg-amber-600/20 text-amber-400 rounded-lg">
            <Clock className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 flex items-center justify-between">
          <div>
            <span className="text-slate-400 text-xs block">Total de Tickets</span>
            <span className="text-xl font-mono font-black text-white">
              {filteredEntries.length}
            </span>
            <span className="text-[10px] text-slate-400 block mt-0.5">
              {unitFilter === 'all' ? 'Todas as unidades' : 'Unidade selecionada'}
            </span>
          </div>
          <div className="p-2 bg-purple-600/20 text-purple-400 rounded-lg">
            <Car className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Unit Performance Breakdown Cards (Visible when viewing all units or comparative) */}
      {units.length > 1 && (
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 shadow-md">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-400" />
              <span>Fechamento & Comparativo Separado por Unidade</span>
            </h3>
            {unitFilter !== 'all' && (
              <button
                onClick={() => setUnitFilter('all')}
                className="text-xs text-blue-400 hover:underline font-semibold"
              >
                Ver Todas as Unidades
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {unitBreakdown.map(({ unit, totalTickets, pago, emAberto, somaGeral }) => {
              const isCurrent = unitFilter === unit.id;

              return (
                <div
                  key={unit.id}
                  className={`bg-slate-950/80 border rounded-xl p-3.5 transition-all flex flex-col justify-between ${
                    isCurrent
                      ? 'border-blue-500 ring-1 ring-blue-500/40'
                      : 'border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-white text-sm flex items-center gap-1.5 truncate">
                        <span>{unit.nome}</span>
                        {unit.codigo && (
                          <span className="text-[10px] font-mono text-slate-400 bg-slate-900 px-1 py-0.2 rounded border border-slate-800">
                            {unit.codigo}
                          </span>
                        )}
                      </span>
                      <span className="text-xs font-mono font-bold text-blue-400">
                        {totalTickets} tickets
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs pt-1.5 border-t border-slate-800/80 mb-2">
                      <div>
                        <span className="text-[10px] text-slate-400 block">Total Já Pago:</span>
                        <strong className="text-emerald-400 font-mono">{formatBRL(pago)}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">Em Aberto:</span>
                        <strong className="text-amber-400 font-mono">{formatBRL(emAberto)}</strong>
                      </div>
                    </div>

                    <div className="bg-slate-900/90 border border-slate-800/60 rounded-lg p-2 flex items-center justify-between text-xs">
                      <span className="text-slate-300 font-semibold">Soma Total Unidade:</span>
                      <span className="font-mono font-black text-white text-sm">
                        {formatBRL(somaGeral)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 pt-2 border-t border-slate-800/60 flex justify-end">
                    <button
                      onClick={() => setUnitFilter(unit.id)}
                      className={`text-xs font-semibold px-2.5 py-1 rounded-lg flex items-center gap-1 transition-colors ${
                        isCurrent
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white'
                      }`}
                    >
                      <ArrowRightCircle className="w-3.5 h-3.5" />
                      <span>{isCurrent ? 'Filtrando Esta' : 'Filtrar Esta Unidade'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Filters Bar: Search & Date Buttons */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
          <input
            type="text"
            placeholder="Buscar por placa, ticket, cliente, modelo ou unidade..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-10 pr-4 py-2 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 transition-colors"
          />
        </div>

        {/* Date Filters */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 text-xs">
          <button
            onClick={() => setDateFilter('today')}
            className={`px-3 py-1.5 rounded-xl font-semibold transition-all ${
              dateFilter === 'today'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
            }`}
          >
            Hoje
          </button>
          <button
            onClick={() => setDateFilter('7days')}
            className={`px-3 py-1.5 rounded-xl font-semibold transition-all ${
              dateFilter === '7days'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
            }`}
          >
            Últimos 7 dias
          </button>
          <button
            onClick={() => setDateFilter('month')}
            className={`px-3 py-1.5 rounded-xl font-semibold transition-all ${
              dateFilter === 'month'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
            }`}
          >
            Mês Atual
          </button>
          <button
            onClick={() => setDateFilter('all')}
            className={`px-3 py-1.5 rounded-xl font-semibold transition-all ${
              dateFilter === 'all'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
            }`}
          >
            Todos
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden shadow-md">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950/80 text-slate-400 border-b border-slate-800 uppercase font-semibold text-[11px]">
              <tr>
                <th className="py-3 px-4">Ticket</th>
                <th className="py-3 px-4">Unidade</th>
                <th className="py-3 px-4">Veículo</th>
                <th className="py-3 px-4">Cliente</th>
                <th className="py-3 px-4">Observações</th>
                <th className="py-3 px-4">Entrada</th>
                <th className="py-3 px-4">Saída</th>
                <th className="py-3 px-4">Permanência</th>
                <th className="py-3 px-4">Valor Total</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-center">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-sans">
              {filteredEntries.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-8 text-center text-slate-500">
                    Nenhum registro encontrado no período selecionado
                    {activeUnitObj ? ` para a unidade ${activeUnitObj.nome}` : ''}.
                  </td>
                </tr>
              ) : (
                filteredEntries.map(entry => {
                  const isPaid = entry.status === 'pago';
                  const isCancelled = entry.status === 'cancelado';

                  return (
                    <tr key={entry.id} className="hover:bg-slate-800/40 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-blue-400 whitespace-nowrap">
                        {entry.label?.codigo_unico || entry.id.substring(0, 8)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-800/80 text-slate-300 border border-slate-700/60">
                          {entry.unidade_nome || units[0]?.nome || 'Matriz'}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-mono font-bold text-white">
                          {entry.vehicle?.placa}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate max-w-[140px]">
                          {entry.vehicle?.modelo}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-300">
                        {entry.vehicle?.cliente?.nome || (
                          <span className="text-slate-500">Avulso</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-300 max-w-[200px]">
                        {entry.observacoes ? (
                          <span className="text-amber-300/90 text-[11px] break-words block" title={entry.observacoes}>
                            {entry.observacoes}
                          </span>
                        ) : (
                          <span className="text-slate-600">-</span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-300">
                        {formatDateTime(entry.horario_entrada)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-300">
                        {formatDateTime(entry.horario_saida)}
                      </td>
                      <td className="py-3 px-4 font-mono whitespace-nowrap">
                        {formatDurationMinutes(entry.tempo_minutos)}
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-white whitespace-nowrap">
                        {formatBRL(entry.valor_total)}
                        {entry.payment?.metodo && (
                          <span className="block text-[10px] text-slate-400 uppercase font-sans">
                            {entry.payment.metodo}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            isPaid
                              ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                              : isCancelled
                              ? 'bg-red-950 text-red-300 border border-red-800'
                              : 'bg-blue-950 text-blue-300 border border-blue-800 animate-pulse'
                          }`}
                        >
                          {entry.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => onSelectEntryForPrint(entry, isPaid)}
                            className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg transition-colors"
                            title={isPaid ? 'Imprimir Recibo de Pagamento' : 'Imprimir Ticket'}
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          {isAdmin && (
                            <button
                              onClick={() => handleDeleteEntry(entry)}
                              className="p-1.5 bg-red-950/40 hover:bg-red-900/60 text-red-400 hover:text-red-300 border border-red-800/40 rounded-lg transition-colors"
                              title="Excluir estadia (Acesso Administrador)"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {filteredEntries.length > 0 && (
              <tfoot className="bg-slate-950/95 text-white font-bold border-t-2 border-slate-700 text-xs">
                <tr>
                  <td
                    colSpan={8}
                    className="py-4 px-4 text-right uppercase tracking-wider text-slate-300 font-mono"
                  >
                    SOMA TOTAL DE TODOS OS TICKETS
                    {activeUnitObj ? ` (${activeUnitObj.nome.toUpperCase()})` : ''} (
                    {filteredEntries.length} TICKETS):
                  </td>
                  <td className="py-4 px-4 font-mono text-base text-emerald-400 font-black whitespace-nowrap">
                    {formatBRL(totalSomaTodosTickets)}
                  </td>
                  <td colSpan={2} className="py-4 px-4 text-slate-400 text-[11px] font-normal">
                    {filteredEntries.filter(e => e.status === 'pago').length} pagos /{' '}
                    {filteredEntries.filter(e => e.status === 'ativo').length} no pátio
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Executive Summary Card at the bottom of the report */}
      <div className="bg-gradient-to-br from-slate-900 to-slate-950 border border-slate-800 rounded-2xl p-5 shadow-xl">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div>
            <span className="text-xs uppercase font-bold text-slate-400 tracking-wider">
              Fechamento do Relatório
              {activeUnitObj ? ` • ${activeUnitObj.nome}` : ' • Todas as Unidades'}
            </span>
            <h3 className="text-lg font-black text-white">Resumo Geral Financeiro</h3>
            <p className="text-xs text-slate-400">
              Totalização consolidada dos tickets exibidos no relatório
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 w-full lg:w-auto">
            <div className="bg-slate-800/80 border border-slate-700/60 rounded-xl p-3.5 text-center">
              <span className="text-[11px] text-slate-400 font-semibold block">Qtd. Tickets</span>
              <span className="text-lg font-mono font-black text-white">
                {filteredEntries.length}
              </span>
            </div>
            <div className="bg-slate-800/80 border border-slate-700/60 rounded-xl p-3.5 text-center">
              <span className="text-[11px] text-emerald-400 font-semibold block">Total Já Pago</span>
              <span className="text-lg font-mono font-black text-emerald-400">
                {formatBRL(totalReceita)}
              </span>
            </div>
            <div className="bg-slate-800/80 border border-slate-700/60 rounded-xl p-3.5 text-center">
              <span className="text-[11px] text-amber-400 font-semibold block">Em Aberto (Pátio)</span>
              <span className="text-lg font-mono font-black text-amber-400">
                {formatBRL(totalEmAberto)}
              </span>
            </div>
            <div className="bg-emerald-950/60 border border-emerald-500/50 rounded-xl p-3.5 text-center col-span-2 sm:col-span-1 shadow-lg shadow-emerald-950/50">
              <span className="text-[11px] text-emerald-300 font-black block uppercase tracking-wider">
                Soma Total Geral
              </span>
              <span className="text-xl font-mono font-black text-emerald-400">
                {formatBRL(totalSomaTodosTickets)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
