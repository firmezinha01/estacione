import React, { useState } from 'react';
import { ParkingProvider, useParking } from './context/ParkingContext';
import { Navbar } from './components/layout/Navbar';
import { Sidebar } from './components/layout/Sidebar';
import { VehicleEntryModal } from './components/entry/VehicleEntryModal';
import { TicketPrintModal } from './components/ticket/TicketPrintModal';
import { QrScannerModal } from './components/scanner/QrScannerModal';
import { CheckoutModal } from './components/checkout/CheckoutModal';
import { LgpdModal } from './components/common/LgpdModal';
import { AttendantDashboard } from './pages/attendant/AttendantDashboard';
import { MensalistasPage } from './pages/attendant/MensalistasPage';
import { TicketValidatorPublic } from './pages/public/TicketValidatorPublic';
import { AdminDashboard } from './pages/admin/AdminDashboard';
import { TariffSettings } from './pages/admin/TariffSettings';
import { ReportsPage } from './pages/admin/ReportsPage';
import { UnitManagement } from './pages/admin/UnitManagement';
import { UserManagement } from './pages/admin/UserManagement';
import { AuditLogsPage } from './pages/admin/AuditLogsPage';
import { LoginPage } from './pages/auth/LoginPage';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { extractTicketCode } from './utils/formatters';
import { Entry, Vehicle } from './types/parking';

const MainContent: React.FC = () => {
  const { entries, settings, createVehicleEntry, isAuthenticated, cloudSyncError, syncWithCloud } = useParking();

  // Navigation
  const [activeTab, setActiveTab] = useState<string>('patio');

  // Modals state (declared unconditionally at the top)
  const [isEntryModalOpen, setIsEntryModalOpen] = useState(false);
  const [isScannerModalOpen, setIsScannerModalOpen] = useState(false);
  const [isLgpdModalOpen, setIsLgpdModalOpen] = useState(false);

  // Printing Modal state
  const [printModalState, setPrintModalState] = useState<{
    entry: Entry | null;
    isOpen: boolean;
    isReceipt: boolean;
  }>({
    entry: null,
    isOpen: false,
    isReceipt: false,
  });

  // Checkout Modal state
  const [checkoutModalState, setCheckoutModalState] = useState<{
    entry: Entry | null;
    isOpen: boolean;
  }>({
    entry: null,
    isOpen: false,
  });

  const [validatorInitialCode, setValidatorInitialCode] = useState<string>('');

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  // Handle entry creation: closes entry modal and opens ticket printer modal
  const handleEntrySuccess = (entry: Entry) => {
    setIsEntryModalOpen(false);
    setPrintModalState({
      entry,
      isOpen: true,
      isReceipt: false,
    });
  };

  // Handle checkout completion: offers to print receipt
  const handleCheckoutComplete = (entry: Entry) => {
    setCheckoutModalState({ entry: null, isOpen: false });
    setPrintModalState({
      entry,
      isOpen: true,
      isReceipt: true,
    });
  };

  // Handle QR scanner detection
  const handleQrScanSuccess = (decodedCode: string) => {
    const cleanCode = extractTicketCode(decodedCode);
    const cleanPlate = cleanCode.replace(/[^A-Z0-9]/g, '');

    // Search in entries
    const found = entries.find(e => {
      const ticket = e.label?.codigo_unico?.toUpperCase();
      const entryIdPrefix = e.id.substring(0, 8).toUpperCase();
      const plate = e.vehicle?.placa?.toUpperCase().replace(/[^A-Z0-9]/g, '');
      return (
        ticket === cleanCode ||
        entryIdPrefix === cleanCode ||
        e.id.toUpperCase() === cleanCode ||
        (plate && plate === cleanPlate)
      );
    });

    if (found) {
      if (found.status === 'ativo') {
        // Open checkout directly for speed
        setCheckoutModalState({ entry: found, isOpen: true });
      } else {
        // Open validator to view paid receipt/status
        setValidatorInitialCode(cleanCode);
        setActiveTab('validador');
      }
    } else {
      // Open validator with searched code
      setValidatorInitialCode(cleanCode);
      setActiveTab('validador');
    }
  };

  // Quick check-in for mensalista vehicle
  const handleQuickMensalistaCheckIn = (vehicle: Vehicle) => {
    const { entry } = createVehicleEntry(
      {
        placa: vehicle.placa,
        modelo: vehicle.modelo,
        cor: vehicle.cor,
        tipo: vehicle.tipo,
        cliente_id: vehicle.cliente_id,
      },
      settings.impressora_padrao || '80mm',
      'Entrada expressa via cadastro de mensalista'
    );
    setPrintModalState({
      entry,
      isOpen: true,
      isReceipt: false,
    });
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Navbar */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenLgpdModal={() => setIsLgpdModalOpen(true)}
      />

      {/* Main Workspace with Sidebar & Content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar */}
        <Sidebar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          onOpenEntryModal={() => setIsEntryModalOpen(true)}
          onOpenScannerModal={() => setIsScannerModalOpen(true)}
        />

        {/* Content Viewport */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full">
          {cloudSyncError && (
            <div className="mb-4 p-3 bg-amber-950/80 border border-amber-700/70 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-200 shadow-lg">
              <div className="flex items-start sm:items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
                <span>
                  <strong className="text-amber-300">Sincronização na nuvem pausada/offline:</strong>{' '}
                  {cloudSyncError} Enquanto isso, os registros ficam salvos apenas neste navegador/celular.
                </span>
              </div>
              <button
                onClick={() => syncWithCloud()}
                className="self-start sm:self-auto shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white font-bold rounded-xl transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Tentar Sincronizar</span>
              </button>
            </div>
          )}
          {activeTab === 'patio' && (
            <AttendantDashboard
              onOpenEntryModal={() => setIsEntryModalOpen(true)}
              onOpenScannerModal={() => setIsScannerModalOpen(true)}
              onSelectEntryForPrint={entry =>
                setPrintModalState({ entry, isOpen: true, isReceipt: false })
              }
              onSelectEntryForCheckout={entry =>
                setCheckoutModalState({ entry, isOpen: true })
              }
            />
          )}

          {activeTab === 'mensalistas' && (
            <MensalistasPage onQuickCheckIn={handleQuickMensalistaCheckIn} />
          )}

          {activeTab === 'validador' && (
            <TicketValidatorPublic
              initialCode={validatorInitialCode}
              onBack={() => setActiveTab('patio')}
              onOpenScanner={() => setIsScannerModalOpen(true)}
              onProceedToCheckout={entry => setCheckoutModalState({ entry, isOpen: true })}
            />
          )}

          {activeTab === 'dashboard' && <AdminDashboard />}

          {activeTab === 'tarifas' && <TariffSettings />}

          {activeTab === 'relatorios' && (
            <ReportsPage
              onSelectEntryForPrint={(entry, isReceipt) =>
                setPrintModalState({ entry, isOpen: true, isReceipt })
              }
            />
          )}

          {activeTab === 'unidades' && <UnitManagement />}

          {activeTab === 'usuarios' && <UserManagement />}

          {activeTab === 'auditoria' && <AuditLogsPage />}
        </main>
      </div>

      {/* Modals */}
      <VehicleEntryModal
        isOpen={isEntryModalOpen}
        onClose={() => setIsEntryModalOpen(false)}
        onEntrySuccess={handleEntrySuccess}
      />

      <TicketPrintModal
        entry={printModalState.entry}
        settings={settings}
        isOpen={printModalState.isOpen}
        onClose={() => setPrintModalState({ entry: null, isOpen: false, isReceipt: false })}
        isReceipt={printModalState.isReceipt}
      />

      <CheckoutModal
        entry={checkoutModalState.entry}
        isOpen={checkoutModalState.isOpen}
        onClose={() => setCheckoutModalState({ entry: null, isOpen: false })}
        onCheckoutComplete={handleCheckoutComplete}
      />

      <QrScannerModal
        isOpen={isScannerModalOpen}
        onClose={() => setIsScannerModalOpen(false)}
        onScanSuccess={handleQrScanSuccess}
      />

      <LgpdModal isOpen={isLgpdModalOpen} onClose={() => setIsLgpdModalOpen(false)} />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <ParkingProvider>
      <MainContent />
    </ParkingProvider>
  );
};

export default App;
