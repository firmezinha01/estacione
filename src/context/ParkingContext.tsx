import React, { createContext, useContext, useState, useEffect, useMemo, ReactNode } from 'react';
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
import { storage } from '../services/storage';

interface ParkingContextType {
  currentUser: User;
  setCurrentUser: (user: User) => void;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<{ success: boolean; message?: string }>;
  logout: () => void;
  settings: Settings;
  updateSettings: (newSettings: Settings) => void;
  units: ParkingUnit[];
  selectedUnitId: string;
  selectedUnit: ParkingUnit | null;
  setSelectedUnitId: (id: string) => void;
  saveUnit: (unit: ParkingUnit) => void;
  deleteUnit: (id: string) => boolean;
  entries: Entry[];
  activeEntries: Entry[];
  vehicles: Vehicle[];
  customers: Customer[];
  auditLogs: AuditLog[];
  cloudSyncError: string | null;
  syncWithCloud: () => Promise<void>;
  refreshData: () => void;
  createVehicleEntry: (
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
    printerSize?: PrinterSize,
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
  ) => { entry: Entry; label: Label; payment?: Payment };
  checkoutEntry: (
    entryId: string,
    paymentMethod: Payment['metodo'],
    valorFinal: number,
    desconto?: number,
    acrescimo?: number
  ) => { success: boolean; message: string; entry?: Entry };
  cancelEntry: (entryId: string, motivo: string) => boolean;
  deleteEntry: (entryId: string) => boolean;
  saveCustomer: (customer: Customer) => Customer;
  deleteCustomer: (id: string) => void;
  resetDatabase: () => void;
  clearTransactions: () => void;
}

const ParkingContext = createContext<ParkingContextType | undefined>(undefined);

export const ParkingProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<User>(() => storage.getCurrentUser());
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => storage.getAuthSession());
  const [settings, setSettings] = useState<Settings>(() => storage.getSettings());
  const [units, setUnits] = useState<ParkingUnit[]>(() => storage.getUnits());
  const [selectedUnitId, setSelectedUnitIdState] = useState<string>(() => storage.getSelectedUnitId());
  const [entries, setEntries] = useState<Entry[]>(() => storage.getEntries());
  const [vehicles, setVehicles] = useState<Vehicle[]>(() => storage.getVehicles());
  const [customers, setCustomers] = useState<Customer[]>(() => storage.getCustomers());
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() => storage.getAuditLogs());
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(() => storage.getCloudSyncError());

  const refreshData = () => {
    setEntries(storage.getEntries());
    setVehicles(storage.getVehicles());
    setCustomers(storage.getCustomers());
    setSettings(storage.getSettings());
    setUnits(storage.getUnits());
    setAuditLogs(storage.getAuditLogs());
    setCurrentUser(storage.getCurrentUser());
    setCloudSyncError(storage.getCloudSyncError());
  };

  const syncWithCloud = async () => {
    const hasUpdates = await storage.syncFromSupabase();
    if (hasUpdates) {
      refreshData();
    } else {
      setCloudSyncError(storage.getCloudSyncError());
    }
  };

  useEffect(() => {
    storage.init();
    refreshData();
    // Synchronize live cloud data from Supabase PostgreSQL
    syncWithCloud();

    const handleVisibilityOrFocus = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        syncWithCloud();
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('focus', handleVisibilityOrFocus);
      document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    }

    const pollTimer = setInterval(() => {
      syncWithCloud();
    }, 15000);

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', handleVisibilityOrFocus);
        document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      }
      clearInterval(pollTimer);
    };
  }, []);

  const login = async (email: string, pass: string): Promise<{ success: boolean; message?: string }> => {
    // Tenta buscar operadores/unidades mais recentes antes de validar login
    await syncWithCloud();

    const cleanUser = email.trim().toLowerCase();
    const cleanPass = pass.trim();

    // 1. Administrator credentials: login 'admin' or 'admin@estacionamento.com' with password '123456'
    if (
      (cleanUser === 'admin' || cleanUser === 'admin@estacionamento.com') &&
      cleanPass === '123456'
    ) {
      const adminUser: User = {
        id: 'b1eebc99-9c0b-4ef8-bb6d-6bb9bd380b22',
        nome: 'Administrador',
        email: 'admin',
        role: 'admin',
        ativo: true,
        senha: '123456',
      };
      storage.setCurrentUser(adminUser);
      storage.setAuthSession(true);
      setCurrentUser(adminUser);
      setIsAuthenticated(true);
      storage.addAuditLog('LOGIN_SUCESSO', { usuario: cleanUser, role: 'admin' });
      return { success: true };
    }

    // 2. Default Attendant credentials
    if (
      (cleanUser === 'atendente' || cleanUser === 'atendente@estacionamento.com') &&
      (cleanPass === 'atendente123' || cleanPass === '123456')
    ) {
      const attendantUser: User = {
        id: 'c1eebc99-9c0b-4ef8-bb6d-6bb9bd380c33',
        nome: 'Carlos Atendente',
        email: 'atendente',
        role: 'atendente',
        ativo: true,
        senha: 'atendente123',
      };
      storage.setCurrentUser(attendantUser);
      storage.setAuthSession(true);
      setCurrentUser(attendantUser);
      setIsAuthenticated(true);
      storage.addAuditLog('LOGIN_SUCESSO', { usuario: cleanUser, role: 'atendente' });
      return { success: true };
    }

    // 3. Registered operators in database / localStorage
    const users = storage.getUsers();
    const found = users.find(
      u =>
        u.email.toLowerCase() === cleanUser ||
        u.nome.toLowerCase() === cleanUser ||
        (cleanUser === 'admin' && u.role === 'admin')
    );

    if (found && found.ativo !== false) {
      const isPasswordMatch = found.senha
        ? found.senha === cleanPass
        : (found.role === 'admin' && (cleanPass === '123456' || cleanPass === 'admin123')) ||
          (found.role === 'atendente' && (cleanPass === 'atendente123' || cleanPass === '123456'));

      if (isPasswordMatch) {
        storage.setCurrentUser(found);
        storage.setAuthSession(true);
        setCurrentUser(found);
        setIsAuthenticated(true);
        if (found.unidade_id && found.unidade_id !== 'all') {
          setSelectedUnitId(found.unidade_id);
        }
        storage.addAuditLog('LOGIN_SUCESSO', { usuario: cleanUser, role: found.role });
        return { success: true };
      }
    }

    storage.addAuditLog('LOGIN_FALHA', { usuario: cleanUser });
    return {
      success: false,
      message: 'Usuário ou senha incorretos. Verifique suas credenciais.',
    };
  };

  const logout = () => {
    storage.setAuthSession(false);
    setIsAuthenticated(false);
    storage.addAuditLog('LOGOUT_SUCESSO', { email: currentUser?.email });
  };

  const updateSettings = (newSettings: Settings) => {
    storage.saveSettings(newSettings);
    setSettings(newSettings);
    refreshData();
  };

  const setSelectedUnitId = (id: string) => {
    storage.setSelectedUnitId(id);
    setSelectedUnitIdState(id);
  };

  const saveUnit = (unit: ParkingUnit) => {
    storage.saveUnit(unit);
    refreshData();
  };

  const deleteUnit = (id: string): boolean => {
    const success = storage.deleteUnit(id);
    if (success) {
      if (selectedUnitId === id) {
        setSelectedUnitId('all');
      }
      refreshData();
    }
    return success;
  };

  const selectedUnit = useMemo(() => {
    if (selectedUnitId === 'all') return null;
    return units.find(u => u.id === selectedUnitId) || null;
  }, [units, selectedUnitId]);

  const createVehicleEntry = (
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
    printerSize: PrinterSize = settings.impressora_padrao || '80mm',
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
  ) => {
    // Resolve which unit to associate with this entry
    const chosenUnitId =
      unidadeOverride?.unidade_id ||
      vehicleData.unidade_id ||
      (selectedUnitId !== 'all' ? selectedUnitId : units[0]?.id);
    const chosenUnit = units.find(u => u.id === chosenUnitId) || units[0];

    const result = storage.createEntry(
      vehicleData,
      printerSize,
      observacoes,
      diariaOptions,
      {
        unidade_id: chosenUnit?.id,
        unidade_nome: chosenUnit?.nome,
      }
    );
    refreshData();
    setTimeout(() => setCloudSyncError(storage.getCloudSyncError()), 1500);
    return result;
  };

  const checkoutEntry = (
    entryId: string,
    paymentMethod: Payment['metodo'],
    valorFinal: number,
    desconto = 0,
    acrescimo = 0
  ) => {
    const result = storage.processCheckout(entryId, paymentMethod, valorFinal, desconto, acrescimo);
    refreshData();
    setTimeout(() => setCloudSyncError(storage.getCloudSyncError()), 1500);
    return result;
  };

  const cancelEntry = (entryId: string, motivo: string) => {
    const success = storage.cancelEntry(entryId, motivo);
    refreshData();
    return success;
  };

  const deleteEntryHandler = (entryId: string) => {
    const success = storage.deleteEntry(entryId);
    refreshData();
    return success;
  };

  const saveCustomerHandler = (customer: Customer) => {
    const saved = storage.saveCustomer(customer);
    refreshData();
    return saved;
  };

  const deleteCustomerHandler = (id: string) => {
    storage.deleteCustomer(id);
    refreshData();
  };

  const resetDatabaseHandler = () => {
    storage.resetDatabase();
    refreshData();
  };

  const clearTransactionsHandler = () => {
    storage.clearTransactions();
    refreshData();
  };

  // Active entries filtered by selected unit (or all if 'all' is selected)
  const activeEntries = useMemo(() => {
    return entries.filter(e => {
      if (e.status !== 'ativo') return false;
      if (selectedUnitId !== 'all' && e.unidade_id && e.unidade_id !== selectedUnitId) {
        return false;
      }
      return true;
    });
  }, [entries, selectedUnitId]);

  return (
    <ParkingContext.Provider
      value={{
        currentUser,
        setCurrentUser,
        isAuthenticated,
        login,
        logout,
        settings,
        updateSettings,
        units,
        selectedUnitId,
        selectedUnit,
        setSelectedUnitId,
        saveUnit,
        deleteUnit,
        entries,
        activeEntries,
        vehicles,
        customers,
        auditLogs,
        cloudSyncError,
        syncWithCloud,
        refreshData,
        createVehicleEntry,
        checkoutEntry,
        cancelEntry,
        deleteEntry: deleteEntryHandler,
        saveCustomer: saveCustomerHandler,
        deleteCustomer: deleteCustomerHandler,
        resetDatabase: resetDatabaseHandler,
        clearTransactions: clearTransactionsHandler,
      }}
    >
      {children}
    </ParkingContext.Provider>
  );
};

export const useParking = (): ParkingContextType => {
  const context = useContext(ParkingContext);
  if (!context) {
    throw new Error('useParking deve ser usado dentro de um ParkingProvider');
  }
  return context;
};
