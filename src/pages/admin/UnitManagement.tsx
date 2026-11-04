import React, { useState } from 'react';
import {
  Building2,
  Plus,
  Edit2,
  Trash2,
  Car,
  MapPin,
  Phone,
  CheckCircle2,
  XCircle,
  X,
  ShieldAlert,
  ArrowRightCircle,
  Sparkles,
} from 'lucide-react';
import { useParking } from '../../context/ParkingContext';
import { ParkingUnit } from '../../types/parking';

export const UnitManagement: React.FC = () => {
  const {
    currentUser,
    units,
    selectedUnitId,
    setSelectedUnitId,
    saveUnit,
    deleteUnit,
    entries,
  } = useParking();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUnit, setEditingUnit] = useState<ParkingUnit | null>(null);

  // Form states
  const [nome, setNome] = useState('');
  const [codigo, setCodigo] = useState('');
  const [endereco, setEndereco] = useState('');
  const [telefone, setTelefone] = useState('');
  const [cnpj, setCnpj] = useState('');
  const [vagasTotais, setVagasTotais] = useState<number>(50);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isAdmin = currentUser.role === 'admin';

  if (!isAdmin) {
    return (
      <div className="max-w-xl mx-auto my-12 bg-slate-900/90 border border-red-500/30 rounded-3xl p-8 text-center shadow-2xl">
        <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-center text-red-400">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-white mb-2">Acesso Restrito ao Administrador</h2>
        <p className="text-sm text-slate-400 leading-relaxed">
          Apenas administradores podem cadastrar e gerenciar as unidades do estacionamento.
        </p>
      </div>
    );
  }

  const handleOpenNew = () => {
    setEditingUnit(null);
    setNome('');
    setCodigo(`U${units.length + 1}`);
    setEndereco('');
    setTelefone('');
    setCnpj('');
    setVagasTotais(50);
    setErrorMsg(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (unit: ParkingUnit) => {
    setEditingUnit(unit);
    setNome(unit.nome);
    setCodigo(unit.codigo || '');
    setEndereco(unit.endereco || '');
    setTelefone(unit.telefone || '');
    setCnpj(unit.cnpj || '');
    setVagasTotais(unit.vagas_totais || 50);
    setErrorMsg(null);
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) {
      setErrorMsg('Informe o nome da unidade.');
      return;
    }

    if (vagasTotais <= 0) {
      setErrorMsg('A quantidade de vagas deve ser maior que zero.');
      return;
    }

    const unitToSave: ParkingUnit = {
      id: editingUnit ? editingUnit.id : `unit-${Date.now()}`,
      nome: nome.trim(),
      codigo: codigo.trim() || undefined,
      endereco: endereco.trim() || undefined,
      telefone: telefone.trim() || undefined,
      cnpj: cnpj.trim() || undefined,
      vagas_totais: Number(vagasTotais),
      ativo: editingUnit ? editingUnit.ativo : true,
      created_at: editingUnit ? editingUnit.created_at : new Date().toISOString(),
    };

    saveUnit(unitToSave);
    setModalOpen(false);
  };

  const handleDelete = (unit: ParkingUnit) => {
    if (units.length <= 1) {
      alert('O sistema precisa ter pelo menos 1 unidade cadastrada.');
      return;
    }

    const hasActiveCars = entries.some(
      e => e.unidade_id === unit.id && e.status === 'ativo'
    );
    if (hasActiveCars) {
      alert(
        'Esta unidade possui veículos atualmente estacionados no pátio. Finalize as estadias antes de excluí-la.'
      );
      return;
    }

    if (
      window.confirm(
        `Tem certeza que deseja excluir a unidade "${unit.nome}"? O histórico de relatórios desta unidade continuará preservado.`
      )
    ) {
      deleteUnit(unit.id);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-slate-900/80 border border-slate-800 p-4 rounded-2xl shadow-lg">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
            <span>Gestão de Unidades & Filiais</span>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-400 font-mono font-semibold border border-blue-500/30">
              {units.length} {units.length === 1 ? 'unidade' : 'unidades'}
            </span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Cadastre múltiplas unidades de estacionamento para controlar pátios e relatórios separadamente
          </p>
        </div>

        <button
          onClick={handleOpenNew}
          className="flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl text-sm transition-all shadow-lg active:scale-95"
        >
          <Plus className="w-4 h-4" />
          <span>Nova Unidade</span>
        </button>
      </div>

      {/* Units Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {units.map(unit => {
          const isSelected = selectedUnitId === unit.id;
          const parkedCarsCount = entries.filter(
            e => e.unidade_id === unit.id && e.status === 'ativo'
          ).length;
          const occupancyRate = Math.min(
            100,
            Math.round((parkedCarsCount / unit.vagas_totais) * 100)
          );

          return (
            <div
              key={unit.id}
              className={`bg-slate-900/90 border rounded-2xl p-4 transition-all duration-200 shadow-md flex flex-col justify-between ${
                isSelected
                  ? 'border-blue-500 ring-2 ring-blue-500/30'
                  : 'border-slate-800 hover:border-slate-700'
              }`}
            >
              <div>
                {/* Header of Card */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`p-2.5 rounded-xl ${
                        isSelected
                          ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      <Building2 className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-bold text-white text-base leading-tight flex items-center gap-1.5">
                        <span>{unit.nome}</span>
                        {unit.codigo && (
                          <span className="text-[10px] font-mono font-bold bg-slate-800 text-slate-300 border border-slate-700 px-1.5 py-0.5 rounded">
                            {unit.codigo}
                          </span>
                        )}
                      </h4>
                      {isSelected ? (
                        <span className="text-[10px] font-bold text-blue-400 flex items-center gap-1 mt-0.5">
                          <CheckCircle2 className="w-3 h-3" /> UNIDADE ATIVA NO MOMENTO
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400 block mt-0.5">
                          {unit.vagas_totais} vagas totais
                        </span>
                      )}
                    </div>
                  </div>

                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                      unit.ativo !== false
                        ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                        : 'bg-red-950 text-red-300 border border-red-800'
                    }`}
                  >
                    {unit.ativo !== false ? 'Ativa' : 'Inativa'}
                  </span>
                </div>

                {/* Details */}
                <div className="mt-3.5 space-y-1.5 text-xs text-slate-300">
                  {unit.endereco && (
                    <div className="flex items-start gap-1.5 text-slate-400">
                      <MapPin className="w-3.5 h-3.5 shrink-0 text-slate-500 mt-0.5" />
                      <span className="truncate">{unit.endereco}</span>
                    </div>
                  )}
                  {unit.telefone && (
                    <div className="flex items-center gap-1.5 text-slate-400">
                      <Phone className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                      <span>{unit.telefone}</span>
                    </div>
                  )}
                </div>

                {/* Occupancy Progress */}
                <div className="mt-3.5 bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-slate-400 flex items-center gap-1">
                      <Car className="w-3.5 h-3.5 text-blue-400" />
                      Ocupação do Pátio:
                    </span>
                    <span className="font-mono font-bold text-white">
                      {parkedCarsCount} / {unit.vagas_totais} vagas
                    </span>
                  </div>
                  <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        occupancyRate > 85
                          ? 'bg-red-500'
                          : occupancyRate > 60
                          ? 'bg-amber-500'
                          : 'bg-emerald-500'
                      }`}
                      style={{ width: `${occupancyRate}%` }}
                    ></div>
                  </div>
                </div>
              </div>

              {/* Bottom Actions */}
              <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2">
                <button
                  onClick={() => setSelectedUnitId(unit.id)}
                  disabled={isSelected}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all ${
                    isSelected
                      ? 'bg-blue-600/20 text-blue-300 border border-blue-500/30 cursor-default'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                  }`}
                  title="Selecionar esta unidade para operar entradas e saídas"
                >
                  <ArrowRightCircle className="w-3.5 h-3.5" />
                  <span>{isSelected ? 'Selecionada' : 'Selecionar'}</span>
                </button>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handleOpenEdit(unit)}
                    className="p-1.5 text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors"
                    title="Editar informações da Unidade"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  {units.length > 1 && (
                    <button
                      onClick={() => handleDelete(unit)}
                      className="p-1.5 text-slate-400 hover:text-red-300 bg-slate-800 hover:bg-red-950/40 rounded-lg transition-colors"
                      title="Excluir Unidade"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal: Nova / Editar Unidade */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md overflow-y-auto">
          <div className="relative w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-5 sm:p-6 text-slate-100 my-auto">
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-blue-400" />
                <h3 className="text-lg font-bold text-white">
                  {editingUnit ? 'Editar Unidade' : 'Cadastrar Nova Unidade'}
                </h3>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {errorMsg && (
              <div className="mt-3 p-2.5 bg-red-950/60 border border-red-800/80 rounded-xl text-xs text-red-300">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSave} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="text-slate-300 font-semibold block mb-1">
                  Nome da Unidade <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={nome}
                  onChange={e => setNome(e.target.value)}
                  placeholder="Ex: Unidade 1 - Centro (Matriz)"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500 font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-300 font-semibold block mb-1">Código (Sigla)</label>
                  <input
                    type="text"
                    value={codigo}
                    onChange={e => setCodigo(e.target.value.toUpperCase())}
                    placeholder="Ex: U1, CENTRO"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500 font-mono uppercase"
                  />
                </div>

                <div>
                  <label className="text-slate-300 font-semibold block mb-1">
                    Vagas Totais <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={vagasTotais}
                    onChange={e => setVagasTotais(parseInt(e.target.value) || 0)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500 font-mono font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="text-slate-300 font-semibold block mb-1">Endereço da Unidade</label>
                <input
                  type="text"
                  value={endereco}
                  onChange={e => setEndereco(e.target.value)}
                  placeholder="Ex: Av. Principal, 1000 - Centro"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-300 font-semibold block mb-1">Telefone / WhatsApp</label>
                  <input
                    type="text"
                    value={telefone}
                    onChange={e => setTelefone(e.target.value)}
                    placeholder="(11) 99999-0000"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500 font-mono"
                  />
                </div>

                <div>
                  <label className="text-slate-300 font-semibold block mb-1">CNPJ (Opcional)</label>
                  <input
                    type="text"
                    value={cnpj}
                    onChange={e => setCnpj(e.target.value)}
                    placeholder="00.000.000/0001-00"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500 font-mono"
                  />
                </div>
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl text-xs shadow"
                >
                  {editingUnit ? 'Salvar Alterações' : 'Cadastrar Unidade'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
