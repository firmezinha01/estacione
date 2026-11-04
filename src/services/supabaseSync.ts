import { supabase } from './supabase';
import {
  Customer,
  Vehicle,
  Entry,
  Label,
  Payment,
  Settings,
  AuditLog,
  User,
  ParkingUnit,
} from '../types/parking';
import { generateUUID, isUUID, toValidUUID } from '../utils/formatters';

/**
 * Service to sync all parking operations directly with the remote Supabase database.
 * Every change in the application is persisted in real time to PostgreSQL via Supabase.
 */

function logSupabaseError(context: string, error: any) {
  if (!error) return;
  const msg = typeof error === 'string' ? error : error.message || '';
  if (
    msg.includes('fetch failed') ||
    msg.includes('Failed to fetch') ||
    msg.includes('NetworkError') ||
    msg.includes('TypeError')
  ) {
    return; // offline or sandbox test environment
  }
  console.error(`[Supabase] ${context}:`, msg, error.details || '');
}

export async function fetchAllFromSupabase(): Promise<{
  settings?: Settings;
  customers?: Customer[];
  vehicles?: Vehicle[];
  entries?: Entry[];
  labels?: Label[];
  payments?: Payment[];
  auditLogs?: AuditLog[];
  users?: User[];
  units?: ParkingUnit[];
} | null> {
  if (!supabase) return null;

  try {
    const [
      settingsRes,
      customersRes,
      vehiclesRes,
      entriesRes,
      labelsRes,
      paymentsRes,
      auditLogsRes,
      usersRes,
      unitsRes,
    ] = await Promise.all([
      supabase.from('settings').select('*').limit(1),
      supabase.from('customers').select('*').order('created_at', { ascending: false }),
      supabase.from('vehicles').select('*').order('created_at', { ascending: false }),
      supabase.from('entries').select('*').order('horario_entrada', { ascending: false }),
      supabase.from('labels').select('*'),
      supabase.from('payments').select('*').order('data_pagamento', { ascending: false }),
      supabase.from('audit_logs').select('*').order('data_hora', { ascending: false }).limit(200),
      supabase.from('users').select('*'),
      supabase.from('units').select('*'),
    ]);

    const result: any = {};

    if (settingsRes.data && settingsRes.data.length > 0) {
      result.settings = settingsRes.data[0];
    }
    if (customersRes.data) {
      result.customers = customersRes.data;
    }
    if (vehiclesRes.data) {
      result.vehicles = vehiclesRes.data;
    }
    if (entriesRes.data) {
      result.entries = entriesRes.data;
    }
    if (labelsRes.data) {
      result.labels = labelsRes.data;
    }
    if (paymentsRes.data) {
      result.payments = paymentsRes.data;
    }
    if (auditLogsRes.data) {
      result.auditLogs = auditLogsRes.data;
    }
    if (usersRes.data && usersRes.data.length > 0) {
      result.users = usersRes.data;
    }
    if (unitsRes.data && unitsRes.data.length > 0) {
      result.units = unitsRes.data;
    }

    return result;
  } catch (err: any) {
    logSupabaseError('Falha ao sincronizar dados', err);
    return null;
  }
}

export async function pushCustomerToSupabase(customer: Customer): Promise<void> {
  if (!supabase) return;
  try {
    const custId = toValidUUID(customer.id);
    const { error } = await supabase.from('customers').upsert({
      id: custId,
      nome: customer.nome,
      telefone: customer.telefone || null,
      cpf: customer.cpf || null,
      email: customer.email || null,
      tipo: customer.tipo || 'avulso',
      mensalidade_valor: customer.mensalidade_valor || 0,
      dia_vencimento: customer.dia_vencimento || 10,
      ativo: customer.ativo !== false,
      consentimento_lgpd: customer.consentimento_lgpd !== false,
      observacoes: customer.observacoes || null,
    });
    if (error) {
      logSupabaseError('Erro ao salvar cliente', error);
    }
  } catch (err: any) {
    logSupabaseError('Erro de conexão ao salvar cliente', err);
  }
}

export async function deleteCustomerFromSupabase(id: string): Promise<void> {
  if (!supabase) return;
  try {
    const custId = toValidUUID(id);
    const { error } = await supabase.from('customers').delete().eq('id', custId);
    if (error) {
      logSupabaseError('Erro ao deletar cliente', error);
    }
  } catch (err: any) {
    logSupabaseError('Erro de conexão ao deletar cliente', err);
  }
}

export async function pushVehicleToSupabase(vehicle: Vehicle): Promise<void> {
  if (!supabase) return;
  try {
    const vehId = toValidUUID(vehicle.id);
    const clienteId = vehicle.cliente_id ? toValidUUID(vehicle.cliente_id) : null;
    const { error } = await supabase.from('vehicles').upsert({
      id: vehId,
      placa: vehicle.placa.toUpperCase().replace(/[^A-Z0-9]/g, ''),
      modelo: vehicle.modelo,
      cor: vehicle.cor,
      tipo: vehicle.tipo,
      cliente_id: clienteId,
    });
    if (error) {
      logSupabaseError('Erro ao salvar veículo', error);
    }
  } catch (err: any) {
    logSupabaseError('Erro de conexão ao salvar veículo', err);
  }
}

export async function pushEntryToSupabase(
  entry: Entry,
  label: Label,
  payment?: Payment,
  customer?: Customer,
  vehicle?: Vehicle
): Promise<void> {
  if (!supabase) return;
  try {
    // 1. Ensure Customer exists if provided
    if (customer) {
      await pushCustomerToSupabase(customer);
    }

    // 2. Ensure Vehicle exists
    if (vehicle) {
      await pushVehicleToSupabase(vehicle);
    }

    const entryId = toValidUUID(entry.id);
    const vehId = toValidUUID(entry.vehicle_id);
    const atendenteEntrada = entry.atendente_entrada_id ? toValidUUID(entry.atendente_entrada_id) : null;
    const atendenteSaida = entry.atendente_saida_id ? toValidUUID(entry.atendente_saida_id) : null;

    // 3. Insert Entry
    const { error: entryErr } = await supabase.from('entries').upsert({
      id: entryId,
      vehicle_id: vehId,
      horario_entrada: entry.horario_entrada,
      horario_saida: entry.horario_saida || null,
      tempo_minutos: entry.tempo_minutos || 0,
      tarifa_calculada: entry.tarifa_calculada || 0,
      valor_desconto: entry.valor_desconto || 0,
      valor_acrescimo: entry.valor_acrescimo || 0,
      valor_total: entry.valor_total || 0,
      status: entry.status,
      unidade_id: entry.unidade_id || null,
      unidade_nome: entry.unidade_nome || null,
      tipo_cobranca: entry.tipo_cobranca || 'tempo',
      valor_diaria_fixa: entry.valor_diaria_fixa || null,
      pago_na_entrada: Boolean(entry.pago_na_entrada),
      data_limite_diaria: entry.data_limite_diaria || null,
      atendente_entrada_id: atendenteEntrada,
      atendente_saida_id: atendenteSaida,
      observacoes: entry.observacoes || null,
    });
    if (entryErr) {
      logSupabaseError('Erro ao salvar entrada', entryErr);
    }

    // 4. Insert Label
    const labelId = toValidUUID(label.id);
    const { error: labelErr } = await supabase.from('labels').upsert({
      id: labelId,
      entry_id: entryId,
      codigo_unico: label.codigo_unico,
      qrcode: label.qrcode,
      impressora: label.impressora,
      status: label.status,
      impresso_em: label.impresso_em,
      utilizado_em: label.utilizado_em || null,
    });
    if (labelErr) {
      logSupabaseError('Erro ao salvar etiqueta/label', labelErr);
    }

    // 5. Insert Payment if prepaid
    if (payment) {
      const payId = toValidUUID(payment.id);
      const { error: payErr } = await supabase.from('payments').upsert({
        id: payId,
        entry_id: entryId,
        valor: payment.valor,
        metodo: payment.metodo,
        status: payment.status,
        data_pagamento: payment.data_pagamento,
        comprovante_codigo: payment.comprovante_codigo,
      });
      if (payErr) {
        logSupabaseError('Erro ao salvar pagamento na entrada', payErr);
      }
    }
  } catch (err: any) {
    logSupabaseError('Erro de conexão ao salvar entrada', err);
  }
}

export async function pushCheckoutToSupabase(
  entry: Entry,
  payment: Payment,
  label?: Label
): Promise<void> {
  if (!supabase) return;
  try {
    const entryId = toValidUUID(entry.id);
    const atendenteSaida = entry.atendente_saida_id ? toValidUUID(entry.atendente_saida_id) : null;

    const { error: entryErr } = await supabase
      .from('entries')
      .update({
        horario_saida: entry.horario_saida || new Date().toISOString(),
        tempo_minutos: entry.tempo_minutos,
        tarifa_calculada: entry.tarifa_calculada,
        valor_desconto: entry.valor_desconto || 0,
        valor_acrescimo: entry.valor_acrescimo || 0,
        valor_total: entry.valor_total,
        status: 'pago',
        atendente_saida_id: atendenteSaida,
      })
      .eq('id', entryId);
    if (entryErr) {
      logSupabaseError('Erro ao atualizar entrada no checkout', entryErr);
    }

    const payId = toValidUUID(payment.id);
    const { error: payErr } = await supabase.from('payments').upsert({
      id: payId,
      entry_id: entryId,
      valor: payment.valor,
      metodo: payment.metodo,
      status: payment.status,
      data_pagamento: payment.data_pagamento,
      comprovante_codigo: payment.comprovante_codigo,
    });
    if (payErr) {
      logSupabaseError('Erro ao salvar pagamento no checkout', payErr);
    }

    if (label) {
      const { error: lblErr } = await supabase
        .from('labels')
        .update({
          status: 'utilizado',
          utilizado_em: label.utilizado_em || new Date().toISOString(),
        })
        .eq('entry_id', entryId);
      if (lblErr) {
        logSupabaseError('Erro ao atualizar etiqueta no checkout', lblErr);
      }
    }
  } catch (err: any) {
    logSupabaseError('Erro de conexão ao processar checkout', err);
  }
}

export async function pushCancelEntryToSupabase(
  entryId: string,
  motivo: string
): Promise<void> {
  if (!supabase) return;
  try {
    const id = toValidUUID(entryId);
    const { error: entryErr } = await supabase
      .from('entries')
      .update({
        status: 'cancelado',
        observacoes: `Cancelado: ${motivo}`,
      })
      .eq('id', id);
    if (entryErr) {
      logSupabaseError('Erro ao cancelar entrada', entryErr);
    }

    const { error: lblErr } = await supabase
      .from('labels')
      .update({
        status: 'cancelado',
      })
      .eq('entry_id', id);
    if (lblErr) {
      logSupabaseError('Erro ao cancelar etiqueta', lblErr);
    }
  } catch (err: any) {
    logSupabaseError('Erro de conexão ao cancelar ticket', err);
  }
}

export async function deleteEntryFromSupabase(entryId: string): Promise<void> {
  if (!supabase) return;
  try {
    const id = toValidUUID(entryId);
    await supabase.from('payments').delete().eq('entry_id', id);
    await supabase.from('labels').delete().eq('entry_id', id);
    const { error } = await supabase.from('entries').delete().eq('id', id);
    if (error) {
      logSupabaseError('Erro ao excluir entrada', error);
    }
  } catch (err: any) {
    logSupabaseError('Erro de conexão ao deletar estadia', err);
  }
}

export async function pushUnitToSupabase(unit: ParkingUnit): Promise<void> {
  if (!supabase) return;
  try {
    const { error } = await supabase.from('units').upsert({
      id: unit.id,
      nome: unit.nome,
      codigo: unit.codigo || null,
      endereco: unit.endereco || null,
      telefone: unit.telefone || null,
      cnpj: unit.cnpj || null,
      vagas_totais: unit.vagas_totais,
      tarifa_hora: unit.tarifa_hora || null,
      tarifa_diaria: unit.tarifa_diaria || null,
      ativo: unit.ativo !== false,
    });
    if (error) {
      logSupabaseError('Erro ao salvar unidade', error);
    }
  } catch (err: any) {
    logSupabaseError('Erro de conexão ao salvar unidade', err);
  }
}

export async function deleteUnitFromSupabase(id: string): Promise<void> {
  if (!supabase) return;
  try {
    const { error } = await supabase.from('units').delete().eq('id', id);
    if (error) {
      logSupabaseError('Erro ao deletar unidade', error);
    }
  } catch (err: any) {
    logSupabaseError('Erro de conexão ao deletar unidade', err);
  }
}

export async function pushUserToSupabase(user: User): Promise<void> {
  if (!supabase) return;
  try {
    const userId = toValidUUID(user.id);
    const { error } = await supabase.from('users').upsert({
      id: userId,
      nome: user.nome,
      email: user.email,
      senha: user.senha || '123456',
      role: user.role,
      unidade_id: user.unidade_id || null,
      unidade_nome: user.unidade_nome || null,
      ativo: user.ativo !== false,
    });
    if (error) {
      logSupabaseError('Erro ao salvar operador', error);
    }
  } catch (err: any) {
    logSupabaseError('Erro de conexão ao salvar operador', err);
  }
}

export async function deleteUserFromSupabase(id: string): Promise<void> {
  if (!supabase) return;
  try {
    const userId = toValidUUID(id);
    const { error } = await supabase.from('users').delete().eq('id', userId);
    if (error) {
      logSupabaseError('Erro ao deletar operador', error);
    }
  } catch (err: any) {
    logSupabaseError('Erro de conexão ao deletar operador', err);
  }
}

export async function pushSettingsToSupabase(settings: Settings): Promise<void> {
  if (!supabase) return;
  try {
    const settingsId = toValidUUID(settings.id);
    const { error } = await supabase
      .from('settings')
      .update({
        nome_estabelecimento: settings.nome_estabelecimento,
        cnpj: settings.cnpj,
        endereco: settings.endereco,
        telefone: settings.telefone,
        tarifa_hora: settings.tarifa_hora,
        tarifa_adicional_hora: settings.tarifa_adicional_hora,
        tarifa_diaria: settings.tarifa_diaria,
        valor_minimo: settings.valor_minimo,
        tolerancia_minutos: settings.tolerancia_minutos,
        tarifa_mensalista: settings.tarifa_mensalista,
        fator_moto: settings.fator_moto,
        fator_camionete: settings.fator_camionete,
        vagas_totais: settings.vagas_totais,
        impressora_padrao: settings.impressora_padrao,
        mensagem_rodape: settings.mensagem_rodape,
        lgpd_termo: settings.lgpd_termo,
        updated_at: new Date().toISOString(),
      })
      .eq('id', settingsId);
    if (error) {
      logSupabaseError('Erro ao salvar configurações', error);
    }
  } catch (err: any) {
    logSupabaseError('Erro de conexão ao salvar configurações', err);
  }
}

export async function pushAuditLogToSupabase(log: AuditLog): Promise<void> {
  if (!supabase) return;
  try {
    const logId = toValidUUID(log.id);
    const usuarioId = log.usuario_id ? toValidUUID(log.usuario_id) : null;
    const { error } = await supabase.from('audit_logs').insert({
      id: logId,
      usuario_id: usuarioId,
      usuario_nome: log.usuario_nome || null,
      acao: log.acao,
      detalhes: log.detalhes || {},
      ip_origem: log.ip_origem || '127.0.0.1 (Web PWA)',
      data_hora: log.data_hora,
    });
    if (error) {
      logSupabaseError('Erro ao registrar log de auditoria', error);
    }
  } catch (err: any) {
    logSupabaseError('Erro de conexão ao registrar log', err);
  }
}

/**
 * Pushes any locally cached data up to Supabase to guarantee that
 * offline/pre-existing data is fully synced to the remote PostgreSQL database.
 */
export async function pushAllLocalDataToSupabase(
  customers: Customer[],
  vehicles: Vehicle[],
  entries: Entry[],
  labels: Label[],
  payments: Payment[],
  units: ParkingUnit[],
  users: User[]
): Promise<void> {
  if (!supabase) return;
  try {
    for (const u of units) {
      await pushUnitToSupabase(u);
    }
    for (const usr of users) {
      await pushUserToSupabase(usr);
    }
    for (const c of customers) {
      await pushCustomerToSupabase(c);
    }
    for (const v of vehicles) {
      await pushVehicleToSupabase(v);
    }
    for (const e of entries) {
      const lbl = labels.find(l => l.entry_id === e.id) || {
        id: generateUUID(),
        entry_id: e.id,
        codigo_unico: e.id.substring(0, 8).toUpperCase(),
        qrcode: e.id.substring(0, 8).toUpperCase(),
        impressora: '80mm' as const,
        status: e.status === 'pago' ? ('utilizado' as const) : ('ativo' as const),
        impresso_em: e.horario_entrada,
      };
      const pay = payments.find(p => p.entry_id === e.id);
      await pushEntryToSupabase(e, lbl, pay);
    }
  } catch (err: any) {
    logSupabaseError('Falha ao sincronizar dados locais para a nuvem', err);
  }
}
