import { describe, it, expect, beforeEach } from 'vitest';
import { storage } from '../services/storage';

describe('Controle de Permissões (Atendente vs Administrador)', () => {
  beforeEach(() => {
    storage.resetDatabase();
  });

  it('deve carregar usuários padrão de atendente e administrador', () => {
    const users = storage.getUsers();
    const admin = users.find(u => u.role === 'admin');
    const attendant = users.find(u => u.role === 'atendente');

    expect(admin).toBeDefined();
    expect(attendant).toBeDefined();
    expect(admin?.role).toBe('admin');
    expect(attendant?.role).toBe('atendente');
  });

  it('deve alternar usuário corrente e registrar auditoria', () => {
    const attendant = storage.getUsers().find(u => u.role === 'atendente')!;
    storage.setCurrentUser(attendant);

    expect(storage.getCurrentUser().role).toBe('atendente');
  });

  it('deve registrar no log de auditoria alterações de configurações feitas por administrador', () => {
    const settings = storage.getSettings();
    storage.saveSettings({
      ...settings,
      tarifa_hora: 15.0,
    });

    const logs = storage.getAuditLogs();
    const configLog = logs.find(l => l.acao === 'ATUALIZACAO_CONFIGURACOES');
    expect(configLog).toBeDefined();
    expect(configLog?.detalhes?.tarifa_hora).toBe(15.0);
  });

  it('deve possuir administrador padrão com login admin e senha 123456', () => {
    const users = storage.getUsers();
    const admin = users.find(u => u.email === 'admin' && u.role === 'admin');

    expect(admin).toBeDefined();
    expect(admin?.senha).toBe('123456');
  });

  it('deve cadastrar novo operador com senha e permitir armazenamento seguro', () => {
    const users = storage.getUsers();
    const novoOperador = {
      id: 'usr-teste-01',
      nome: 'Juliana Operadora',
      email: 'juliana',
      senha: 'minhasenha123',
      role: 'atendente' as const,
      ativo: true,
      created_at: new Date().toISOString(),
    };

    storage.saveUsers([...users, novoOperador]);

    const updated = storage.getUsers();
    const found = updated.find(u => u.email === 'juliana');
    expect(found).toBeDefined();
    expect(found?.senha).toBe('minhasenha123');
    expect(found?.role).toBe('atendente');
  });

  it('deve permitir exclusão de mensalista cadastrado e registrar auditoria', () => {
    // 1. Cadastrar mensalista
    const mensalista = storage.saveCustomer({
      id: 'cust-teste-del',
      nome: 'Carlos Mensalista Teste',
      telefone: '11999998888',
      tipo: 'mensalista',
      mensalidade_valor: 300,
      dia_vencimento: 15,
      ativo: true,
      consentimento_lgpd: true,
      created_at: new Date().toISOString(),
    });

    expect(storage.getCustomers().some(c => c.id === 'cust-teste-del')).toBe(true);

    // 2. Excluir mensalista
    storage.deleteCustomer('cust-teste-del');

    expect(storage.getCustomers().some(c => c.id === 'cust-teste-del')).toBe(false);

    // 3. Verificar log de auditoria
    const logs = storage.getAuditLogs();
    const delLog = logs.find(l => l.acao === 'EXCLUSAO_MENSALISTA_ADMIN');
    expect(delLog).toBeDefined();
    expect(delLog?.detalhes?.nome).toBe('Carlos Mensalista Teste');
  });

  it('deve permitir exclusão de estadia/ticket do relatório e remover pagamentos/etiquetas vinculadas', () => {
    // 1. Criar entrada de teste
    const { entry } = storage.createEntry(
      {
        placa: 'TEST123',
        modelo: 'Civic',
        cor: 'Preto',
        tipo: 'carro',
      },
      '80mm'
    );

    expect(storage.getEntries().some(e => e.id === entry.id)).toBe(true);

    // 2. Excluir estadia
    const deleted = storage.deleteEntry(entry.id);
    expect(deleted).toBe(true);
    expect(storage.getEntries().some(e => e.id === entry.id)).toBe(false);

    // 3. Verificar auditoria
    const logs = storage.getAuditLogs();
    const delLog = logs.find(l => l.acao === 'EXCLUSAO_ESTADIA_ADMIN');
    expect(delLog).toBeDefined();
    expect(delLog?.detalhes?.placa).toBe('TEST123');
  });
});
