import React from 'react';
import { Divider, Modal } from '@/components/ui';
import { formatINR } from '@/utils';

export interface PaymentReceiptModalProps {
  receipt: any;
  onClose: () => void;
}

export function PaymentReceiptModal({ receipt, onClose }: PaymentReceiptModalProps) {
  return (
    <Modal open={receipt !== null} onClose={onClose} title="Payment Receipt">
      {receipt && (
        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span>Receipt #:</span>
            <strong className="font-mono">{receipt.receiptNumber}</strong>
          </div>
          <div className="flex justify-between">
            <span>Resident:</span>
            <strong>{receipt.residentName}</strong>
          </div>
          <div className="flex justify-between">
            <span>Date:</span>
            <span>{receipt.paymentDate}</span>
          </div>
          <div className="flex justify-between">
            <span>Method:</span>
            <span>{receipt.paymentMethod}</span>
          </div>
          <Divider className="my-2" />
          <div className="flex justify-between text-base font-bold">
            <span>Amount:</span>
            <span className="text-emerald-600">{formatINR(receipt.amount)}</span>
          </div>
        </div>
      )}
    </Modal>
  );
}
