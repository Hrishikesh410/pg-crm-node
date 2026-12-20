import React from 'react';
import { Divider, Modal } from '@/components/ui';
import { formatDisplayDate, formatINR } from '@/utils';

export interface SettlementStatementModalProps {
  settlement: any;
  onClose: () => void;
}

export function SettlementStatementModal({
  settlement,
  onClose,
}: SettlementStatementModalProps) {
  return (
    <Modal open={settlement !== null} onClose={onClose} title="Final Settlement Statement">
      {settlement && (
        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span>Resident:</span>
            <strong>{settlement.residentName}</strong>
          </div>
          <div className="flex justify-between">
            <span>Move-In → Move-Out:</span>
            <span>
              {formatDisplayDate(settlement.moveInDate)} →{' '}
              {formatDisplayDate(settlement.moveOutDate)}
            </span>
          </div>
          <div className="flex justify-between">
            <span>Deposit Held Before Checkout:</span>
            <span>{formatINR(settlement.depositHeldBeforeCheckout)}</span>
          </div>
          <div className="flex justify-between">
            <span>Pending Rent Dues:</span>
            <span className="text-rose-600">{formatINR(settlement.pendingRentDues)}</span>
          </div>
          <div className="flex justify-between">
            <span>Checkout Deductions:</span>
            <span className="text-rose-600">{formatINR(settlement.checkoutDeduction)}</span>
          </div>
          <Divider />
          <div className="flex justify-between text-base font-bold">
            <span>Final Refund to Resident:</span>
            <span className="text-emerald-700 dark:text-emerald-400">
              {formatINR(settlement.finalRefundAmount)}
            </span>
          </div>
          {Number(settlement.finalPayableAmount) > 0 && (
            <div className="flex justify-between text-base font-bold">
              <span>Remaining Payable by Resident:</span>
              <span className="text-rose-600">{formatINR(settlement.finalPayableAmount)}</span>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
