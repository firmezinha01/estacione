import {
  AuditLog,
  Customer,
  Entry,
  Label,
  ParkingUnit,
  Payment,
  PrinterSize,
  Settings,
  User,
  Vehicle,
} from '../types/parking';
import { extractTicketCode, generateUUID } from '../utils/formatters';
import {
  fetchAllFromSupabase,
  pushCustomerToSupabase,
  deleteCustomerFromSupabase,
  pushVehicleToSupabase,
  pushEntryToSupabase,
  pushCheckoutToSupabase,
  pushCancelEntryToSupabase,
  deleteEntryFromSupabase,
  pushSettingsToSupabase,
  pushAuditLogToSupabase,
  pushUnitToSupabase,
  deleteUnitFromSupabase,
  pushUserToSupabase,
  deleteUserFromSupabase,
  pushAllLocalDataToSupabase,
  getLastCloudSyncError,
  hasPendingCloudSync,
  setPendingCloudSync,
} from './supabaseSync';

const STORAGE_KEYS = {
  USERS: 'estacionamento_users',
  UNITS: 'estacionamento_units',
  SELECTED_UNIT: 'estacionamento_selected_unit',
  CUSTOMERS: 'estacionamento_customers',
  VEHICLES: 'estacionamento_vehicles',
  ENTRIES: 'estacionamento_entries',
  PAYMENTS: 'estacionamento_payments',
  LABELS: 'estacionamento_labels',
  SETTINGS: 'estacionamento_settings',
  AUDIT_LOGS: 'estacionamento_audit_logs',
  CURRENT_USER: 'estacionamento_current_user',
  AUTH_SESSION: 'estacionamento_auth_session',
  SUPABASE_CONFIG: 'estacionamento_supabase_config',
};

// Initial Seed Settings (Standard UUID)
export const initialSettings: Settings = {
  id: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
  nome_estabelecimento: 'EstacioneFácil Prime',
  cnpj: '24.891.732/0001-44',
  endereco: 'Av. Faria Lima, 2100 - Itaim Bibi, São Paulo - SP',
  telefone: '(11) 97123-4567',
  tarifa_hora: 12.00,
  tarifa_adicional_hora: 6.00,
  tarifa_diaria: 70.00,
  valor_minimo: 8.00,
  tolerancia_minutos: 15,
  tarifa_mensalista: 280.00,
  fator_moto: 0.70,
  fator_camionete: 1.25,
  vagas_totais: 60,
  impressora_padrao: '80mm',
  mensagem_rodape: 'Obrigado pela preferência! Mantenha seu comprovante. Não nos responsabilizamos por objetos de valor deixados no interior do veículo.',
  lgpd_termo: 'Seus dados são protegidos nos termos da LGPD e utilizados estritamente para segurança e faturamento do serviço.',
};

// Initial Seed Users (Standard UUIDs)
export const initialUsers: User[] = [
  {
    id: 'b1eebc99-9c0b-4ef8-bb6d-6bb9bd380b22',
    nome: 'Administrador',
    email: 'admin',
    role: 'admin',
    ativo: true,
    senha: '123456',
    created_at: new Date(Date.now() - 30 * 86400000).toISOString(),
  },
  {
    id: 'c1eebc99-9c0b-4ef8-bb6d-6bb9bd380c33',
    nome: 'Carlos Atendente',
    email: 'atendente',
    role: 'atendente',
    ativo: true,
    senha: 'atendente123',
    created_at: new Date(Date.now() - 20 * 86400000).toISOString(),
  },
];

// Initial Units (Suporte a Múltiplas Unidades)
export const initialUnits: ParkingUnit[] = [
  {
    id: 'unit-matriz-01',
    nome: 'Unidade 1 - Centro (Matriz)',
    codigo: 'U1',
    endereco: 'Av. Principal, 1000 - Centro',
    telefone: '(11) 97123-4567',
    vagas_totais: 60,
    ativo: true,
    created_at: new Date().toISOString(),
  },
  {
    id: 'unit-filial-02',
    nome: 'Unidade 2 - Filial',
    codigo: 'U2',
    endereco: 'Rua do Comércio, 500 - Bairro',
    telefone: '(11) 98888-2222',
    vagas_totais: 40,
    ativo: true,
    created_at: new Date().toISOString(),
  },
];

// Limpeza de dados de demonstração: Banco inicia 100% limpo para testes reais
export const initialCustomers: Customer[] = [];

// Limpeza total de dados mock/demo: Banco limpo para testes reais
export const initialVehicles: Vehicle[] = [];
export const initialEntries: Entry[] = [];
export const initialLabels: Label[] = [];
export const initialPayments: Payment[] = [];

// Initial Audit Logs (Standard UUIDs)
export const initialAuditLogs: AuditLog[] = [
  {
    id: 'c1111111-1111-4111-8111-111111111111',
    usuario_nome: 'Sistema',
    acao: 'SISTEMA_INICIADO',
    detalhes: { modo: 'Produção / Testes Reais', versao: '2.0.0' },
    data_hora: new Date().toISOString(),
  },
];

class StorageService {
  private memoryStore: Record<string, string> = {};

  private isLocalStorageAvailable(): boolean {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  }

  private getItem<T>(key: string, fallback: T): T {
    try {
      if (this.isLocalStorageAvailable()) {
        const data = localStorage.getItem(key);
        if (!data) return fallback;
        return JSON.parse(data) as T;
      } else {
        const data = this.memoryStore[key];
        if (!data) return fallback;
        return JSON.parse(data) as T;
      }
    } catch {
      return fallback;
    }
  }

  private setItem<T>(key: string, value: T): void {
    try {
      const serialized = JSON.stringify(value);
      if (this.isLocalStorageAvailable()) {
        localStorage.setItem(key, serialized);
      } else {
        this.memoryStore[key] = serialized;
      }
    } catch (e) {
      console.error('Erro salvando no storage:', e);
    }
  }

  // Init storage with production data
  init(): void {
    if (!this.getItem(STORAGE_KEYS.SETTINGS, null)) {
      this.setItem(STORAGE_KEYS.SETTINGS, initialSettings);
    }
    if (!this.getItem(STORAGE_KEYS.USERS, null)) {
      this.setItem(STORAGE_KEYS.USERS, initialUsers);
    }
    if (!this.getItem(STORAGE_KEYS.UNITS, null)) {
      this.setItem(STORAGE_KEYS.UNITS, initialUnits);
    }
    if (!this.getItem(STORAGE_KEYS.CUSTOMERS, null)) {
      this.setItem(STORAGE_KEYS.CUSTOMERS, initialCustomers);
    }
    if (!this.getItem(STORAGE_KEYS.VEHICLES, null)) {
      this.setItem(STORAGE_KEYS.VEHICLES, initialVehicles);
    }
    if (!this.getItem(STORAGE_KEYS.ENTRIES, null)) {
      this.setItem(STORAGE_KEYS.ENTRIES, initialEntries);
    }
    if (!this.getItem(STORAGE_KEYS.LABELS, null)) {
      this.setItem(STORAGE_KEYS.LABELS, initialLabels);
    }
    if (!this.getItem(STORAGE_KEYS.PAYMENTS, null)) {
      this.setItem(STORAGE_KEYS.PAYMENTS, initialPayments);
    }
    if (!this.getItem(STORAGE_KEYS.AUDIT_LOGS, null)) {
      this.setItem(STORAGE_KEYS.AUDIT_LOGS, initialAuditLogs);
    }
    if (!this.getItem(STORAGE_KEYS.CURRENT_USER, null)) {
      this.setItem(STORAGE_KEYS.CURRENT_USER, initialUsers[0]);
    }

    // Auto-migration: Purge any legacy mock/demo entries from localStorage
    const demoEntryIds = new Set([
      'f1111111-1111-4111-8111-111111111111',
      'f2222222-2222-4222-8222-222222222222',
      'f3333333-3333-4333-8333-333333333333',
      'f4444444-4444-4444-8444-444444444444',
      'f5555555-5555-4555-8555-555555555555',
    ]);
    const storedEntries = this.getItem<Entry[]>(STORAGE_KEYS.ENTRIES, []);
    if (storedEntries.some(e => demoEntryIds.has(e.id))) {
      const cleanEntries = storedEntries.filter(e => !demoEntryIds.has(e.id));
      this.setItem(STORAGE_KEYS.ENTRIES, cleanEntries);
    }

    const demoCustomerIds = new Set([
      'd1111111-1111-4111-8111-111111111111',
      'd2222222-2222-4222-8222-222222222222',
      'd3333333-3333-4333-8333-333333333333',
    ]);
    const storedCustomers = this.getItem<Customer[]>(STORAGE_KEYS.CUSTOMERS, []);
    if (storedCustomers.some(c => demoCustomerIds.has(c.id))) {
      this.setItem(
        STORAGE_KEYS.CUSTOMERS,
        storedCustomers.filter(c => !demoCustomerIds.has(c.id))
      );
    }

    const demoVehicleIds = new Set([
      'e1111111-1111-4111-8111-111111111111',
      'e2222222-2222-4222-8222-222222222222',
      'e3333333-3333-4333-8333-333333333333',
      'e4444444-4444-4444-8444-444444444444',
      'e5555555-5555-4555-8555-555555555555',
    ]);
    const storedVehicles = this.getItem<Vehicle[]>(STORAGE_KEYS.VEHICLES, []);
    if (storedVehicles.some(v => demoVehicleIds.has(v.id))) {
      this.setItem(
        STORAGE_KEYS.VEHICLES,
        storedVehicles.filter(v => !demoVehicleIds.has(v.id))
      );
    }
  }

  getCloudSyncError(): string | null {
    return getLastCloudSyncError();
  }

  /**
   * Synchronize all data from Supabase PostgreSQL cloud database into local storage
   */
  async syncFromSupabase(): Promise<boolean> {
    let data = await fetchAllFromSupabase();
    if (!data) return false;

    const localCustomers = this.getCustomers();
    const localVehicles = this.getVehicles();
    const localEntries = this.getEntries();
    const localLabels = this.getItem<Label[]>(STORAGE_KEYS.LABELS, []);
    const localPayments = this.getItem<Payment[]>(STORAGE_KEYS.PAYMENTS, []);
    const localUnits = this.getUnits();
    const localUsers = this.getUsers();

    const needsInitialPush =
      (!data.entries || data.entries.length === 0) &&
      (!data.customers || data.customers.length === 0) &&
      (localEntries.length > 0 || localCustomers.length > 0 || localVehicles.length > 0);

    // Se há dados pendentes criados offline/com erro ou primeira carga local -> nuvem, sobe antes de sobrescrever
    if (hasPendingCloudSync() || needsInitialPush) {
      const pushed = await pushAllLocalDataToSupabase(
        localCustomers,
        localVehicles,
        localEntries,
        localLabels,
        localPayments,
        localUnits,
        localUsers
      );
      if (pushed) {
        setPendingCloudSync(false);
        const refreshed = await fetchAllFromSupabase();
        if (refreshed) data = refreshed;
      }
    }

    const setIfChanged = <T>(key: string, value: T): boolean => {
      try {
        const serialized = JSON.stringify(value);
        const current = this.isLocalStorageAvailable()
          ? localStorage.getItem(key)
          : this.memoryStore[key];
        if (current === serialized) return false;
        this.setItem(key, value);
        return true;
      } catch {
        this.setItem(key, value);
        return true;
      }
    };

    let updated = false;

    if (data.settings && setIfChanged(STORAGE_KEYS.SETTINGS, data.settings)) {
      updated = true;
    }
    if (data.units && data.units.length > 0 && setIfChanged(STORAGE_KEYS.UNITS, data.units)) {
      updated = true;
    }
    if (data.users && data.users.length > 0 && setIfChanged(STORAGE_KEYS.USERS, data.users)) {
      updated = true;
    }
    if (!hasPendingCloudSync()) {
      if (data.customers && setIfChanged(STORAGE_KEYS.CUSTOMERS, data.customers)) {
        updated = true;
      }
      if (data.vehicles && setIfChanged(STORAGE_KEYS.VEHICLES, data.vehicles)) {
        updated = true;
      }
      if (data.entries && setIfChanged(STORAGE_KEYS.ENTRIES, data.entries)) {
        updated = true;
      }
      if (data.labels && setIfChanged(STORAGE_KEYS.LABELS, data.labels)) {
        updated = true;
      }
      if (data.payments && setIfChanged(STORAGE_KEYS.PAYMENTS, data.payments)) {
        updated = true;
      }
    }
    if (data.auditLogs && data.auditLogs.length > 0 && setIfChanged(STORAGE_KEYS.AUDIT_LOGS, data.auditLogs)) {
      updated = true;
    }

    return updated;
  }

  // Settings
  getSettings(): Settings {
    return this.getItem<Settings>(STORAGE_KEYS.SETTINGS, initialSettings);
  }

  saveSettings(settings: Settings): void {
    this.setItem(STORAGE_KEYS.SETTINGS, settings);
    pushSettingsToSupabase(settings).catch(() => {});
    this.addAuditLog('ATUALIZACAO_CONFIGURACOES', {
      tarifa_hora: settings.tarifa_hora,
      tarifa_diaria: settings.tarifa_diaria,
      tolerancia_minutos: settings.tolerancia_minutos,
    });
  }

  // Users
  getUsers(): User[] {
    const list = this.getItem<User[]>(STORAGE_KEYS.USERS, initialUsers);
    let modified = false;

    // Ensure admin user exists with email: 'admin' and senha: '123456'
    const adminIndex = list.findIndex(u => u.email === 'admin' || u.role === 'admin');
    if (adminIndex === -1) {
      list.unshift(initialUsers[0]);
      modified = true;
    } else {
      if (list[adminIndex].email !== 'admin' || list[adminIndex].senha !== '123456') {
        list[adminIndex] = {
          ...list[adminIndex],
          email: 'admin',
          senha: '123456',
        };
        modified = true;
      }
    }

    // Ensure all users have a fallback senha
    list.forEach(u => {
      if (!u.senha) {
        u.senha = u.role === 'admin' ? '123456' : 'atendente123';
        modified = true;
      }
    });

    if (modified) {
      this.setItem(STORAGE_KEYS.USERS, list);
    }

    return list;
  }

  saveUsers(users: User[]): void {
    this.setItem(STORAGE_KEYS.USERS, users);
    users.forEach(u => {
      pushUserToSupabase(u).catch(() => {});
    });
  }

  deleteUser(id: string): void {
    const list = this.getUsers().filter(u => u.id !== id);
    this.setItem(STORAGE_KEYS.USERS, list);
    deleteUserFromSupabase(id).catch(() => {});
  }

  // Parking Units (Gestão de Múltiplas Unidades)
  getUnits(): ParkingUnit[] {
    return this.getItem<ParkingUnit[]>(STORAGE_KEYS.UNITS, initialUnits);
  }

  saveUnits(units: ParkingUnit[]): void {
    this.setItem(STORAGE_KEYS.UNITS, units);
  }

  saveUnit(unit: ParkingUnit): ParkingUnit {
    const list = this.getUnits();
    if (!unit.id) {
      unit.id = `unit-${Date.now()}`;
    }
    const idx = list.findIndex(u => u.id === unit.id);
    if (idx >= 0) {
      list[idx] = unit;
    } else {
      list.push(unit);
    }
    this.saveUnits(list);
    pushUnitToSupabase(unit).catch(() => {});
    this.addAuditLog('CADASTRO_UNIDADE', { id: unit.id, nome: unit.nome });
    return unit;
  }

  deleteUnit(id: string): boolean {
    const list = this.getUnits();
    if (list.length <= 1) {
      return false; // Manter pelo menos 1 unidade ativa
    }
    const filtered = list.filter(u => u.id !== id);
    this.saveUnits(filtered);
    deleteUnitFromSupabase(id).catch(() => {});
    this.addAuditLog('EXCLUSAO_UNIDADE', { id });
    return true;
  }

  getSelectedUnitId(): string {
    const units = this.getUnits();
    const defaultUnit = units[0]?.id || 'all';
    return this.getItem<string>(STORAGE_KEYS.SELECTED_UNIT, defaultUnit);
  }

  setSelectedUnitId(unitId: string): void {
    this.setItem(STORAGE_KEYS.SELECTED_UNIT, unitId);
  }

  getCurrentUser(): User {
    return this.getItem<User>(STORAGE_KEYS.CURRENT_USER, initialUsers[0]);
  }

  setCurrentUser(user: User): void {
    this.setItem(STORAGE_KEYS.CURRENT_USER, user);
  }

  getAuthSession(): boolean {
    if (!this.isLocalStorageAvailable()) return true;
    return localStorage.getItem(STORAGE_KEYS.AUTH_SESSION) === 'true';
  }

  setAuthSession(authenticated: boolean): void {
    if (this.isLocalStorageAvailable()) {
      if (authenticated) {
        localStorage.setItem(STORAGE_KEYS.AUTH_SESSION, 'true');
      } else {
        localStorage.removeItem(STORAGE_KEYS.AUTH_SESSION);
      }
    }
  }

  // Customers
  getCustomers(): Customer[] {
    return this.getItem<Customer[]>(STORAGE_KEYS.CUSTOMERS, initialCustomers);
  }

  saveCustomer(customer: Customer, skipRemoteSync = false): Customer {
    const list = this.getCustomers();
    if (!customer.id) {
      customer.id = generateUUID();
    }
    const idx = list.findIndex(c => c.id === customer.id);
    if (idx >= 0) {
      list[idx] = customer;
    } else {
      list.push(customer);
    }
    this.setItem(STORAGE_KEYS.CUSTOMERS, list);
    if (!skipRemoteSync) {
      pushCustomerToSupabase(customer).catch(() => {});
    }
    return customer;
  }

  deleteCustomer(id: string): void {
    const customer = this.getCustomers().find(c => c.id === id);
    const list = this.getCustomers().filter(c => c.id !== id);
    this.setItem(STORAGE_KEYS.CUSTOMERS, list);

    // Disassociate customer from any vehicles they had registered
    const vehicles = this.getItem<Vehicle[]>(STORAGE_KEYS.VEHICLES, initialVehicles);
    const updatedVehicles = vehicles.map(v => (v.cliente_id === id ? { ...v, cliente_id: undefined } : v));
    this.setItem(STORAGE_KEYS.VEHICLES, updatedVehicles);

    deleteCustomerFromSupabase(id).catch(() => {});
    this.addAuditLog('EXCLUSAO_MENSALISTA_ADMIN', {
      id,
      nome: customer?.nome,
      telefone: customer?.telefone,
    });
  }

  // Vehicles
  getVehicles(): Vehicle[] {
    const vehicles = this.getItem<Vehicle[]>(STORAGE_KEYS.VEHICLES, initialVehicles);
    const customers = this.getCustomers();
    return vehicles.map(v => ({
      ...v,
      cliente: customers.find(c => c.id === v.cliente_id),
    }));
  }

  findVehicleByPlate(plate: string): Vehicle | undefined {
    const cleanPlate = plate.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const vehicles = this.getVehicles();
    return vehicles.find(v => v.placa.toUpperCase().replace(/[^A-Z0-9]/g, '') === cleanPlate);
  }

  saveVehicle(vehicle: Vehicle, skipRemoteSync = false): Vehicle {
    const list = this.getItem<Vehicle[]>(STORAGE_KEYS.VEHICLES, initialVehicles);
    if (!vehicle.id) {
      vehicle.id = generateUUID();
    }
    const cleanPlate = vehicle.placa.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const idx = list.findIndex(v => v.placa.toUpperCase().replace(/[^A-Z0-9]/g, '') === cleanPlate);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...vehicle };
    } else {
      list.push(vehicle);
    }
    this.setItem(STORAGE_KEYS.VEHICLES, list);
    if (!skipRemoteSync) {
      pushVehicleToSupabase(vehicle).catch(() => {});
    }
    return vehicle;
  }

  // Entries
  getEntries(): Entry[] {
    const entries = this.getItem<Entry[]>(STORAGE_KEYS.ENTRIES, initialEntries);
    const vehicles = this.getVehicles();
    const labels = this.getItem<Label[]>(STORAGE_KEYS.LABELS, initialLabels);
    const payments = this.getItem<Payment[]>(STORAGE_KEYS.PAYMENTS, initialPayments);

    return entries.map(e => ({
      ...e,
      vehicle: vehicles.find(v => v.id === e.vehicle_id),
      label: labels.find(l => l.entry_id === e.id),
      payment: payments.find(p => p.entry_id === e.id),
    }));
  }

  getActiveEntries(): Entry[] {
    return this.getEntries().filter(e => e.status === 'ativo');
  }

  findEntryByTicketCode(code: string): Entry | undefined {
    if (!code) return undefined;
    const cleanCode = extractTicketCode(code);
    const searchCleanPlate = cleanCode.replace(/[^A-Z0-9]/g, '');
    const entries = this.getEntries();
    return entries.find(e => {
      const labelCode = e.label?.codigo_unico?.toUpperCase();
      const entryIdPrefix = e.id.substring(0, 8).toUpperCase();
      const plate = e.vehicle?.placa?.toUpperCase().replace(/[^A-Z0-9]/g, '');
      return (
        labelCode === cleanCode ||
        entryIdPrefix === cleanCode ||
        e.id.toUpperCase() === cleanCode ||
        (plate && plate === searchCleanPlate)
      );
    });
  }

  createEntry(
    vehicleData: {
      placa: string;
      modelo: string;
      cor: string;
      tipo: Vehicle['tipo'];
      cliente_id?: string;
      cliente_nome?: string;
      cliente_telefone?: string;
      unidade_id?: string;
      unidade_nome?: string;
    },
    printerSize: '58mm' | '80mm' = '80mm',
    observacoes?: string,
    diariaOptions?: {
      tipo_cobranca?: 'tempo' | 'diaria_fixa';
      valor_diaria_fixa?: number | null;
      pago_na_entrada?: boolean;
      metodo_pagamento_entrada?: Payment['metodo'];
    },
    unidadeOverride?: {
      unidade_id?: string;
      unidade_nome?: string;
    }
  ): { entry: Entry; label: Label; payment?: Payment } {
    // 0. Handle Customer creation/linking if nome or telefone is provided
    let clienteId = vehicleData.cliente_id;
    let customer: Customer | undefined;

    if (vehicleData.cliente_nome?.trim() || vehicleData.cliente_telefone?.trim()) {
      const cleanPhone = (vehicleData.cliente_telefone || '').replace(/\D/g, '');
      const existingCust = clienteId
        ? this.getCustomers().find(c => c.id === clienteId)
        : this.getCustomers().find(c => cleanPhone && c.telefone.replace(/\D/g, '') === cleanPhone);

      if (existingCust) {
        if (vehicleData.cliente_nome?.trim()) {
          existingCust.nome = vehicleData.cliente_nome.trim();
        }
        if (vehicleData.cliente_telefone?.trim()) {
          existingCust.telefone = vehicleData.cliente_telefone.trim();
        }
        customer = this.saveCustomer(existingCust, true);
        clienteId = customer.id;
      } else {
        customer = this.saveCustomer({
          id: generateUUID(),
          nome: vehicleData.cliente_nome?.trim() || 'Cliente Avulso',
          telefone: vehicleData.cliente_telefone?.trim() || '',
          tipo: 'avulso',
          ativo: true,
          consentimento_lgpd: true,
          created_at: new Date().toISOString(),
        }, true);
        clienteId = customer.id;
      }
    } else if (clienteId) {
      customer = this.getCustomers().find(c => c.id === clienteId);
    }

    // 1. Resolve unit for entry
    const units = this.getUnits();
    const targetUnitId =
      unidadeOverride?.unidade_id || vehicleData.unidade_id || this.getSelectedUnitId();
    const matchedUnit =
      units.find(u => u.id === targetUnitId) || units[0] || initialUnits[0];
    const unitId = matchedUnit?.id || 'unit-matriz-01';
    const unitName =
      unidadeOverride?.unidade_nome ||
      vehicleData.unidade_nome ||
      matchedUnit?.nome ||
      'Unidade 1 - Centro (Matriz)';

    // 2. Save or retrieve vehicle
    let vehicle = this.findVehicleByPlate(vehicleData.placa);
    if (!vehicle) {
      vehicle = {
        id: generateUUID(),
        placa: vehicleData.placa.toUpperCase().trim(),
        modelo: vehicleData.modelo.trim(),
        cor: vehicleData.cor.trim(),
        tipo: vehicleData.tipo,
        cliente_id: clienteId,
        cliente: customer,
        created_at: new Date().toISOString(),
      };
      this.saveVehicle(vehicle, true);
    } else if (clienteId && vehicle.cliente_id !== clienteId) {
      vehicle.cliente_id = clienteId;
      vehicle.cliente = customer;
      this.saveVehicle(vehicle, true);
    } else if (customer) {
      vehicle.cliente = customer;
    }

    // 3. Determine billing type
    const isDiaria =
      diariaOptions?.tipo_cobranca === 'diaria_fixa' &&
      diariaOptions.valor_diaria_fixa != null &&
      diariaOptions.valor_diaria_fixa > 0;
    const isPrepaid = isDiaria && Boolean(diariaOptions.pago_na_entrada);
    const fixedRate = isDiaria ? Number(diariaOptions.valor_diaria_fixa) : 0;

    // 4. Create entry record with standard UUID and associated unit
    const entryId = generateUUID();
    const newEntry: Entry = {
      id: entryId,
      vehicle_id: vehicle.id,
      unidade_id: unitId,
      unidade_nome: unitName,
      horario_entrada: new Date().toISOString(),
      tempo_minutos: 0,
      tarifa_calculada: isDiaria ? fixedRate : 0,
      valor_desconto: 0,
      valor_acrescimo: 0,
      valor_total: isDiaria ? fixedRate : 0,
      status: 'ativo',
      tipo_cobranca: isDiaria ? 'diaria_fixa' : 'tempo',
      valor_diaria_fixa: isDiaria ? fixedRate : null,
      pago_na_entrada: isPrepaid,
      observacoes,
      created_at: new Date().toISOString(),
    };

    // 4. Generate secure ticket label with anti-replay QR Code
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let codePart = '';
    for (let i = 0; i < 6; i++) {
      codePart += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    const ticketCode = `EST-${codePart}`;

    const newLabel: Label = {
      id: generateUUID(),
      entry_id: entryId,
      codigo_unico: ticketCode,
      qrcode: ticketCode,
      impressora: printerSize,
      status: 'ativo',
      impresso_em: new Date().toISOString(),
    };

    // If prepaid on arrival, record the payment immediately
    let initialPayment: Payment | undefined;
    if (isPrepaid) {
      initialPayment = {
        id: generateUUID(),
        entry_id: entryId,
        valor: fixedRate,
        metodo: diariaOptions.metodo_pagamento_entrada || 'pix',
        status: 'pago',
        data_pagamento: newEntry.horario_entrada,
        comprovante_codigo: `PRE-${Math.random().toString(36).substring(2, 9).toUpperCase()}`,
        created_at: newEntry.horario_entrada,
      };
      const payments = this.getItem<Payment[]>(STORAGE_KEYS.PAYMENTS, initialPayments);
      payments.unshift(initialPayment);
      this.setItem(STORAGE_KEYS.PAYMENTS, payments);
      newEntry.payment = initialPayment;
    }

    // Save entry and label to local cache
    const entries = this.getItem<Entry[]>(STORAGE_KEYS.ENTRIES, initialEntries);
    entries.unshift(newEntry);
    this.setItem(STORAGE_KEYS.ENTRIES, entries);

    const labels = this.getItem<Label[]>(STORAGE_KEYS.LABELS, initialLabels);
    labels.unshift(newLabel);
    this.setItem(STORAGE_KEYS.LABELS, labels);

    // Live persistence to Supabase PostgreSQL database
    pushEntryToSupabase(newEntry, newLabel, initialPayment, customer, vehicle).catch(err => {
      console.warn('Erro salvando no Supabase em segundo plano:', err);
    });

    this.addAuditLog(
      isPrepaid
        ? 'ENTRADA_VEICULO_DIARIA_PREPAGA'
        : isDiaria
        ? 'ENTRADA_VEICULO_DIARIA_FIXA'
        : 'ENTRADA_VEICULO',
      {
        placa: vehicle.placa,
        ticket: ticketCode,
        tipo: vehicle.tipo,
        tipo_cobranca: newEntry.tipo_cobranca,
        valor_diaria_fixa: newEntry.valor_diaria_fixa,
        pago_na_entrada: isPrepaid,
        metodo_pagamento: diariaOptions?.metodo_pagamento_entrada,
        horario: newEntry.horario_entrada,
      }
    );

    return {
      entry: {
        ...newEntry,
        vehicle,
        label: newLabel,
        payment: initialPayment,
      },
      label: newLabel,
      payment: initialPayment,
    };
  }

  processCheckout(
    entryId: string,
    paymentMethod: Payment['metodo'],
    valorFinal: number,
    desconto: number = 0,
    acrescimo: number = 0
  ): { success: boolean; message: string; entry?: Entry } {
    const currentEntry = this.getEntries().find(e => e.id === entryId);
    if (!currentEntry) {
      return { success: false, message: 'Ticket/Entrada não localizada no sistema.' };
    }

    if (currentEntry.status === 'pago') {
      return {
        success: false,
        message: 'Este ticket já foi utilizado e baixado anteriormente.',
      };
    }

    if (currentEntry.status === 'cancelado') {
      return {
        success: false,
        message: 'Este ticket foi cancelado e não pode ser finalizado.',
      };
    }

    const exitTime = new Date().toISOString();
    const startMs = new Date(currentEntry.horario_entrada).getTime();
    const endMs = new Date(exitTime).getTime();
    const tempoMinutos = Math.max(1, Math.floor((endMs - startMs) / (1000 * 60)));

    let existingPayment = currentEntry.payment;
    let paymentToSave = existingPayment;

    // Create a new payment if not already prepaid or if there is a remaining amount
    if (!currentEntry.pago_na_entrada || valorFinal > 0) {
      const paymentId = generateUUID();
      paymentToSave = {
        id: paymentId,
        entry_id: entryId,
        valor: valorFinal,
        metodo: paymentMethod,
        status: 'pago',
        data_pagamento: exitTime,
        comprovante_codigo: `REC-${Math.random().toString(36).substring(2, 9).toUpperCase()}`,
        created_at: exitTime,
      };

      const payments = this.getItem<Payment[]>(STORAGE_KEYS.PAYMENTS, initialPayments);
      payments.unshift(paymentToSave);
      this.setItem(STORAGE_KEYS.PAYMENTS, payments);
    }

    // Update label to utilized (anti-replay)
    const labels = this.getItem<Label[]>(STORAGE_KEYS.LABELS, initialLabels);
    const labelIdx = labels.findIndex(l => l.entry_id === entryId);
    if (labelIdx >= 0) {
      labels[labelIdx].status = 'utilizado';
      labels[labelIdx].utilizado_em = exitTime;
      this.setItem(STORAGE_KEYS.LABELS, labels);
    }

    // Update entry status
    const rawEntries = this.getItem<Entry[]>(STORAGE_KEYS.ENTRIES, initialEntries);
    const rawIdx = rawEntries.findIndex(e => e.id === entryId);
    if (rawIdx >= 0) {
      rawEntries[rawIdx].status = 'pago';
      rawEntries[rawIdx].horario_saida = exitTime;
      rawEntries[rawIdx].tempo_minutos = tempoMinutos;
      rawEntries[rawIdx].tarifa_calculada = valorFinal + desconto - acrescimo;
      rawEntries[rawIdx].valor_desconto = desconto;
      rawEntries[rawIdx].valor_acrescimo = acrescimo;
      rawEntries[rawIdx].valor_total = valorFinal;
      this.setItem(STORAGE_KEYS.ENTRIES, rawEntries);
    }

    const updatedEntry: Entry = {
      ...currentEntry,
      status: 'pago',
      horario_saida: exitTime,
      tempo_minutos: tempoMinutos,
      valor_total: valorFinal,
      valor_desconto: desconto,
      valor_acrescimo: acrescimo,
      payment: paymentToSave,
      label: labelIdx >= 0 ? labels[labelIdx] : undefined,
    };

    // Live persistence to Supabase
    if (paymentToSave) {
      pushCheckoutToSupabase(
        updatedEntry,
        paymentToSave,
        labelIdx >= 0 ? labels[labelIdx] : undefined
      ).catch(() => {});
    }

    this.addAuditLog('BAIXA_SAIDA_SUCESSO', {
      entryId,
      placa: updatedEntry.vehicle?.placa,
      ticket: updatedEntry.label?.codigo_unico,
      valor: valorFinal,
      metodo: paymentMethod,
      tempoMinutos,
    });

    return {
      success: true,
      message: 'Saída e pagamento processados com sucesso!',
      entry: updatedEntry,
    };
  }

  cancelEntry(entryId: string, motivo: string): boolean {
    const raw = this.getItem<Entry[]>(STORAGE_KEYS.ENTRIES, initialEntries);
    const idx = raw.findIndex(e => e.id === entryId);
    if (idx < 0) return false;
    raw[idx].status = 'cancelado';
    raw[idx].observacoes = `${raw[idx].observacoes ? raw[idx].observacoes + ' | ' : ''}Cancelado: ${motivo}`;
    this.setItem(STORAGE_KEYS.ENTRIES, raw);

    pushCancelEntryToSupabase(entryId, motivo).catch(() => {});
    this.addAuditLog('CANCELAMENTO_TICKET', { entryId, motivo });
    return true;
  }

  deleteEntry(entryId: string): boolean {
    const entries = this.getEntries();
    const target = entries.find(e => e.id === entryId);
    if (!target) return false;

    const raw = this.getItem<Entry[]>(STORAGE_KEYS.ENTRIES, initialEntries);
    const updated = raw.filter(e => e.id !== entryId);
    this.setItem(STORAGE_KEYS.ENTRIES, updated);

    // Remove associated payments and labels
    const payments = this.getItem<Payment[]>(STORAGE_KEYS.PAYMENTS, initialPayments);
    const updatedPayments = payments.filter(p => p.entry_id !== entryId);
    this.setItem(STORAGE_KEYS.PAYMENTS, updatedPayments);

    const labels = this.getItem<Label[]>(STORAGE_KEYS.LABELS, initialLabels);
    const updatedLabels = labels.filter(l => l.entry_id !== entryId);
    this.setItem(STORAGE_KEYS.LABELS, updatedLabels);

    deleteEntryFromSupabase(entryId).catch(() => {});
    this.addAuditLog('EXCLUSAO_ESTADIA_ADMIN', {
      entryId,
      placa: target.vehicle?.placa,
      ticket: target.label?.codigo_unico,
      status: target.status,
    });
    return true;
  }

  // Audit Logs
  getAuditLogs(): AuditLog[] {
    return this.getItem<AuditLog[]>(STORAGE_KEYS.AUDIT_LOGS, initialAuditLogs);
  }

  addAuditLog(acao: string, detalhes?: Record<string, any>): void {
    const user = this.getCurrentUser();
    const log: AuditLog = {
      id: generateUUID(),
      usuario_id: user?.id,
      usuario_nome: user?.nome || 'Sistema',
      acao,
      detalhes,
      ip_origem: '127.0.0.1 (Web PWA)',
      data_hora: new Date().toISOString(),
    };
    const logs = this.getItem<AuditLog[]>(STORAGE_KEYS.AUDIT_LOGS, initialAuditLogs);
    logs.unshift(log);
    if (logs.length > 500) logs.length = 500;
    this.setItem(STORAGE_KEYS.AUDIT_LOGS, logs);

    pushAuditLogToSupabase(log).catch(() => {});
  }

  // Clear current active patio and tickets without affecting settings, units or users
  clearTransactions(): void {
    this.setItem(STORAGE_KEYS.ENTRIES, []);
    this.setItem(STORAGE_KEYS.PAYMENTS, []);
    this.setItem(STORAGE_KEYS.LABELS, []);
    this.setItem(STORAGE_KEYS.VEHICLES, []);
    this.addAuditLog('LIMPEZA_PATIO_HISTORICO', {
      motivo: 'Zerar pátio e movimentação para início de testes reais',
    });
  }

  // Reset database completely for real tests
  resetDatabase(): void {
    if (this.isLocalStorageAvailable()) {
      localStorage.clear();
    }
    this.memoryStore = {};
    this.init();
    this.addAuditLog('RESET_BANCO_DADOS', { acao: 'Banco reinicializado para testes reais' });
  }
}

export const storage = new StorageService();
storage.init();
