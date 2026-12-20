import React, { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { formatDisplayDate, formatINR, formatShortDate } from '@/utils';
import { ConfirmDialog, DataTable, ErrorBoundary, Pagination } from '@/components/shared';
import {
  Banner,
  Button,
  Card,
  Divider,
  HelpTip,
  Input,
  Modal,
  Select,
  Textarea,
} from '@/components/ui';
import { ChangePasswordModal, LoginPage, authService } from '@/features/authentication';
import { AppConfigProvider } from '@/contexts';
import { defaultAppConfig, getConfiguredNavigation, mergeAppConfig } from '@/config';

vi.mock('@/contexts/AuthContext', () => ({
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
  useAuth: () => ({
    user: null,
    loading: false,
    login: vi.fn(),
    logout: vi.fn(),
    refresh: vi.fn(),
  }),
}));

describe('PG CRM Client Workflows & White-Label Architecture', () => {
  it('formats amounts in Indian Rupees (₹) and human-readable dates', () => {
    expect(formatINR(12450)).toContain('12,450.00');
    expect(formatINR(12450)).toContain('₹');
    expect(formatDisplayDate('2026-06-16')).toBe('16 Jun 2026');
    expect(formatShortDate('2026-06-30')).toBe('30 Jun');
  });

  it('renders login page with default white-label config and validates password requirement', async () => {
    render(
      <AppConfigProvider initialConfig={{ auth: { defaultEmail: 'owner@example.com' } }}>
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </AppConfigProvider>
    );
    expect(screen.getByText(defaultAppConfig.appName)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByText(/password is required/i)).toBeInTheDocument();
  });

  it('applies default logo palette tokens and supports white-label overrides', () => {
    const { rerender } = render(
      <AppConfigProvider>
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </AppConfigProvider>
    );

    expect(document.documentElement.style.getPropertyValue('--color-primary')).toBe('#C24D33');
    expect(document.documentElement.style.getPropertyValue('--color-primary-hover')).toBe('#A33D26');
    expect(document.documentElement.style.getPropertyValue('--brand-default')).toBe('#F1886F');
    expect(document.documentElement.style.getPropertyValue('--color-secondary')).toBe('#1E8393');
    expect(document.documentElement.style.getPropertyValue('--radius-card')).toBe('16px');
    expect(document.documentElement.style.getPropertyValue('--radius-button')).toBe('12px');

    rerender(
      <AppConfigProvider
        key="custom-tenant"
        initialConfig={{
          appName: 'Metro Living CRM',
          companyName: 'Metro Stays Pvt Ltd',
          tagline: 'Co-Living Operations Suite',
          logoFull: '',
          branding: { primaryColor: '#2563eb', sidebarColor: '#0f172a' },
        }}
      >
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </AppConfigProvider>
    );

    expect(screen.getByText('Metro Living CRM')).toBeInTheDocument();
    expect(screen.getByText('Co-Living Operations Suite')).toBeInTheDocument();
    expect(document.title).toBe('Metro Living CRM — Co-Living Operations Suite');
    expect(document.documentElement.style.getPropertyValue('--color-primary')).toBe('#2563eb');
    expect(document.documentElement.style.getPropertyValue('--color-brand-500')).toBe('37 99 235');
    expect(document.documentElement.style.getPropertyValue('--color-sidebar')).toBe('#0f172a');
  });

  it('filters navigation and supports custom labels via white-label feature configuration', () => {
    const customConfig = mergeAppConfig(defaultAppConfig, {
      features: {
        electricity: false,
        maintenance: false,
      },
      navigation: {
        labels: {
          residents: 'Tenants',
        },
      },
    });

    const nav = getConfiguredNavigation(customConfig);
    const allIds = [...nav.mainNavItems, ...nav.moreNavItems].map((i) => i.id);

    expect(allIds).not.toContain('electricity');
    expect(allIds).not.toContain('maintenance');
    expect(allIds).toContain('residents');
    expect(nav.mainNavItems.find((i) => i.id === 'residents')?.label).toBe('Tenants');
  });

  it('ConfirmDialog triggers onConfirm and onCancel callbacks for destructive operations', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <ConfirmDialog
        open={true}
        title="Reverse Payment"
        message="Are you sure you want to reverse this payment?"
        confirmLabel="Confirm Reversal"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Reversal' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('DataTable filters rows via search input', () => {
    const rows = [
      { id: 1, name: 'Rohan Kulkarni' },
      { id: 2, name: 'Priya Nair' },
    ];
    render(
      <DataTable
        data={rows}
        rowKey={(r) => r.id}
        columns={[{ key: 'name', header: 'Name', render: (r) => r.name }]}
        searchPlaceholder="Search residents..."
        searchFilter={(r, q) => r.name.toLowerCase().includes(q)}
        renderMobileCard={(r) => <div>{r.name}</div>}
      />
    );
    const input = screen.getByPlaceholderText('Search residents...');
    fireEvent.change(input, { target: { value: 'Rohan' } });
    expect(screen.getAllByText('Rohan Kulkarni').length).toBeGreaterThan(0);
    expect(screen.queryByText('Priya Nair')).not.toBeInTheDocument();
  });

  it('meets WCAG keyboard & ARIA patterns for Modal, HelpTip, Banner, and Pagination', () => {
    const onClose = vi.fn();
    const onPageChange = vi.fn();
    render(
      <>
        <Banner type="error" message="Payment failed" onClose={vi.fn()} />
        <HelpTip text="Helpful guidance" />
        <Pagination page={2} pageSize={10} totalItems={30} onPageChange={onPageChange} />
        <Modal open={true} onClose={onClose} title="Edit Record">
          <button type="button">Save</button>
        </Modal>
      </>
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Payment failed');
    expect(screen.getByRole('navigation', { name: 'Pagination' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeInTheDocument();

    const dialog = screen.getByRole('dialog', { name: 'Edit Record' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    const helpBtn = screen.getByRole('button', { name: 'Page help' });
    expect(helpBtn).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(helpBtn);
    expect(helpBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Helpful guidance')).toBeInTheDocument();
  });

  it('renders accessible common UI primitives (Button, Input, Select, Textarea, Card, Divider)', () => {
    const onSelectChange = vi.fn();
    render(
      <Card>
        <Input
          label="Monthly Rent"
          required
          error="Rent must be positive"
          defaultValue="12000"
        />
        <Select
          label="Property Status"
          placeholderOption="All Statuses"
          options={[
            { value: 'ACTIVE', label: 'Active' },
            { value: 'VACANT', label: 'Vacant' },
          ]}
          value=""
          onChange={onSelectChange}
        />
        <Textarea label="Notes" hint="Optional remarks" />
        <Divider label="Actions" />
        <Button loading>Saving</Button>
      </Card>
    );

    const rentInput = screen.getByLabelText(/monthly rent/i);
    expect(rentInput).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Rent must be positive');

    const statusSelect = screen.getByLabelText(/property status/i);
    expect(statusSelect).toHaveClass('appearance-none', 'pr-10');
    fireEvent.change(statusSelect, { target: { value: 'ACTIVE' } });
    expect(onSelectChange).toHaveBeenCalledTimes(1);

    expect(screen.getByLabelText(/notes/i)).toBeInTheDocument();
    expect(screen.getByText('Optional remarks')).toBeInTheDocument();
    expect(screen.getByRole('separator')).toHaveTextContent('Actions');

    const loadingBtn = screen.getByRole('button', { name: /saving/i });
    expect(loadingBtn).toBeDisabled();
    expect(loadingBtn).toHaveAttribute('aria-busy', 'true');
  });

  it('ErrorBoundary catches render crashes and recovers when Try Again is clicked', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    let shouldThrow = true;
    function UnstableChild() {
      if (shouldThrow) throw new Error('Simulated render crash');
      return <div>Recovered safely</div>;
    }

    render(
      <ErrorBoundary>
        <UnstableChild />
      </ErrorBoundary>
    );

    expect(screen.getByRole('alert')).toHaveTextContent(/something went wrong/i);
    shouldThrow = false;
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(screen.getByText('Recovered safely')).toBeInTheDocument();
    consoleSpy.mockRestore();
  });

  it('ChangePasswordModal validates password rules and submits via authService', async () => {
    const spy = vi.spyOn(authService, 'changePassword').mockResolvedValue('Password updated successfully.');
    render(<ChangePasswordModal open={true} onClose={vi.fn()} />);

    fireEvent.change(screen.getByLabelText(/current password/i), { target: { value: 'OldPass1' } });
    fireEvent.change(screen.getByLabelText(/^new password/i), { target: { value: 'NewPass2' } });
    fireEvent.change(screen.getByLabelText(/confirm new password/i), { target: { value: 'Mismatch2' } });
    fireEvent.click(screen.getByRole('button', { name: /update password/i }));
    expect(await screen.findByText(/do not match/i)).toBeInTheDocument();
    expect(spy).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/confirm new password/i), { target: { value: 'NewPass2' } });
    fireEvent.click(screen.getByRole('button', { name: /update password/i }));
    expect(await screen.findByText(/password updated successfully/i)).toBeInTheDocument();
    expect(spy).toHaveBeenCalledWith('OldPass1', 'NewPass2');
    spy.mockRestore();
  });

  it('Modal preserves input focus across parent re-renders with inline onClose callbacks', () => {
    function StatefulFormModal() {
      const [name, setName] = useState('');
      const [phone, setPhone] = useState('');
      return (
        <Modal open={true} onClose={() => {}} title="New Booking">
          <Input label="Full Name" value={name} onChange={(e) => setName(e.target.value)} />
          <Input label="Mobile" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Modal>
      );
    }

    render(<StatefulFormModal />);
    const phoneInput = screen.getByLabelText(/mobile/i);
    phoneInput.focus();
    expect(phoneInput).toHaveFocus();

    fireEvent.change(phoneInput, { target: { value: '98765' } });
    expect(phoneInput).toHaveFocus();
    fireEvent.change(phoneInput, { target: { value: '9876543210' } });
    expect(phoneInput).toHaveFocus();
  });
});
