"use client";

import React from "react";
import { X, Printer, Download, Receipt } from "lucide-react";
import type { Order } from "../../types/order";

interface BillModalProps {
  isOpen: boolean;
  onClose: () => void;
  orders: Order[];
  onPay?: (orderId: string, paymentData: any) => Promise<void>;
  isPaying?: boolean;
}

export function BillModal({
  isOpen,
  onClose,
  orders,
  onPay,
  isPaying,
}: BillModalProps) {
  const [selectedMethod, setSelectedMethod] = React.useState<"cash" | "e-wallet">(
    "cash",
  );
  const [amountTendered, setAmountTendered] = React.useState<string>("");

  if (!isOpen || orders.length === 0) return null;

  // Calculate totals
  const baseTotal = orders.reduce(
    (sum, order) => sum + (Number(order.total) || 0),
    0,
  );
  const subtotal = orders.reduce(
    (sum, order) => sum + (Number(order.subtotal) || 0),
    0,
  );
  const tax = orders.reduce((sum, order) => sum + (Number(order.tax) || 0), 0);

  // Auto apply 10% discount if total > 100
  const isAutoDiscount = baseTotal > 100;

  // Use stored discount if paid, otherwise use auto-calculated discount
  const isPaid = orders.every((o) => o.isPaid);
  const firstOrder = orders[0];

  const discountType = isPaid
    ? firstOrder.discountPercentage
      ? "percentage"
      : firstOrder.discountAmount
        ? "fixed"
        : "none"
    : isAutoDiscount
      ? "percentage"
      : "none";

  const discountValue = isPaid
    ? firstOrder.discountPercentage || firstOrder.discountAmount || 0
    : isAutoDiscount
      ? 10
      : 0;

  const discountAmount =
    discountType === "percentage"
      ? (baseTotal * discountValue) / 100
      : discountType === "fixed"
        ? discountValue
        : 0;

  const finalTotal = Math.max(0, baseTotal - discountAmount);
  const unpaidOrders = orders.filter((o) => !o.isPaid);
  const invoiceNumber =
    (firstOrder as Order & { invoiceNumber?: string }).invoiceNumber ||
    `INV-${firstOrder.orderId?.slice(-6) || firstOrder.id}`;
  const tenderedNumber =
    amountTendered.trim() !== "" ? Number(amountTendered) : finalTotal;
  const isTenderedValid =
    selectedMethod !== "cash" ||
    (!Number.isNaN(tenderedNumber) && tenderedNumber >= Number(finalTotal.toFixed(2)));
  const changeDue =
    selectedMethod === "cash" && tenderedNumber > finalTotal
      ? tenderedNumber - finalTotal
      : 0;

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadInvoice = () => {
    const lines = [
      `INVOICE: ${invoiceNumber}`,
      `Table: ${firstOrder.tableNumber || "N/A"}`,
      `Status: ${isPaid ? "PAID" : "UNPAID"}`,
      `Date: ${new Date().toLocaleString()}`,
      `----------------------------------------`,
      ...orders.flatMap((o) =>
        o.items.map(
          (item) =>
            `${item.quantity}x ${item.menuItemName} - $${(
              Number(item.unitPrice || item.price || 0) * item.quantity
            ).toFixed(2)}`,
        ),
      ),
      `----------------------------------------`,
      `Subtotal: $${subtotal.toFixed(2)}`,
      `Tax: $${tax.toFixed(2)}`,
      ...(discountAmount > 0
        ? [`Discount: -$${discountAmount.toFixed(2)}`]
        : []),
      `Total Due: $${finalTotal.toFixed(2)}`,
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${invoiceNumber}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-white w-full max-w-md rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-6 border-b border-gray-100 flex items-center justify-between">
          <h3 className="text-xl font-bold text-gray-900">Preview Invoice</h3>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-full transition-colors"
          >
            <X className="w-6 h-6 text-gray-500" />
          </button>
        </div>

        {/* Printable Area */}
        <div className="p-8 overflow-y-auto" id="printable-bill">
          <div className="text-center mb-6">
            <h2 className="text-2xl font-black text-gray-900 border-b-2 border-orange-100 pb-2 uppercase tracking-tight">
              Receipt
            </h2>
            <div className="mt-3 flex items-center justify-between text-[10px] font-bold uppercase tracking-widest">
              <span className="text-gray-500">{invoiceNumber}</span>
              <span
                className={`px-2 py-0.5 rounded-full ${
                  isPaid
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-amber-100 text-amber-700"
                }`}
              >
                {isPaid ? "PAID" : "UNPAID"}
              </span>
            </div>
            <div className="mt-2 flex justify-between text-[10px] text-gray-500 font-bold uppercase tracking-widest">
              <span>Table {orders[0]?.tableNumber || "N/A"}</span>
              <span>
                {new Date().toLocaleDateString()}{" "}
                {new Date().toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            </div>
          </div>

          <div className="space-y-4 mb-6">
            {orders.map((order, oIdx) => (
              <div
                key={oIdx}
                className="border-b border-dashed border-gray-200 pb-4 last:border-0"
              >
                <div className="text-[10px] text-gray-400 font-bold mb-2 uppercase">
                  Order #{order.orderId?.slice(-6) || order.id}
                </div>
                {order.items.map((item, iIdx) => (
                  <div
                    key={iIdx}
                    className="flex justify-between text-sm mb-1.5"
                  >
                    <div className="flex-1 pr-4">
                      <span className="text-gray-800 font-medium">
                        {item.quantity}x {item.menuItemName}
                      </span>
                      {item.modifiers && item.modifiers.length > 0 && (
                        <div className="ml-4">
                          {item.modifiers.map((mod, mIdx) => (
                            <p
                              key={mIdx}
                              className="text-[10px] text-gray-500 italic"
                            >
                              + {mod.modifierOptionName}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                    <span className="font-bold text-gray-900">
                      $
                      {(
                        Number(item.unitPrice || item.price || 0) *
                        item.quantity
                      ).toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            ))}
          </div>

          <div className="space-y-2 border-t border-gray-100 pt-4 bg-gray-50/50 p-4 rounded-2xl">
            <div className="flex justify-between text-sm text-gray-600 font-medium">
              <span>Subtotal:</span>
              <span>${subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-sm text-gray-600 font-medium">
              <span>Tax:</span>
              <span>${tax.toFixed(2)}</span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-sm text-green-600 font-bold">
                <span>
                  Discount (
                  {discountType === "percentage"
                    ? `${discountValue}%`
                    : "Fixed"}
                  ):
                </span>
                <span>-${discountAmount.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between text-xl font-black text-gray-900 pt-2 border-t border-gray-100 mt-2">
              <span>Total Due:</span>
              <span className="text-slate-900">
                ${(finalTotal || baseTotal).toFixed(2)}
              </span>
            </div>
          </div>

          <div className="mt-8 text-center">
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-[0.2em]">
              Thank you for dining with us!
            </p>
            <div className="mt-4 flex justify-center grayscale opacity-30">
              <div className="w-12 h-12 border border-gray-300 rounded flex items-center justify-center text-[8px] text-gray-400">
                LOGO
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-6 bg-white border-t border-gray-100 flex flex-col gap-3">
          <div className="flex gap-3">
            <button
              onClick={onClose}
              className="flex-1 py-3 text-gray-600 font-bold hover:bg-gray-50 rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handlePrint}
              className="flex-1 py-3 bg-slate-100 text-slate-700 rounded-xl font-bold hover:bg-slate-200 transition-all flex items-center justify-center gap-2"
            >
              <Printer className="w-5 h-5" />
              <span>Print</span>
            </button>
            <button
              onClick={handleDownloadInvoice}
              className="py-3 px-4 bg-slate-100 text-slate-700 rounded-xl font-bold hover:bg-slate-200 transition-all flex items-center justify-center gap-2"
              title="Download Invoice"
            >
              <Download className="w-5 h-5" />
            </button>
          </div>

          {!isPaid && onPay && (
            <div className="space-y-3">
              <div className="flex gap-2 p-1 bg-slate-100 rounded-xl">
                <button
                  onClick={() => setSelectedMethod("cash")}
                  className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${selectedMethod === "cash"
                      ? "bg-white text-orange-600 shadow-sm"
                      : "text-slate-500 hover:text-slate-700"
                    }`}
                >
                  Cash Payment
                </button>
                <button
                  onClick={() => setSelectedMethod("e-wallet")}
                  className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${selectedMethod === "e-wallet"
                      ? "bg-white text-blue-600 shadow-sm"
                      : "text-slate-500 hover:text-slate-700"
                    }`}
                >
                  E-Wallet (Other)
                </button>
              </div>

              {selectedMethod === "cash" && (
                <div className="flex items-center justify-between gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <div className="flex-1">
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      Cash Tendered
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      placeholder={finalTotal.toFixed(2)}
                      value={amountTendered}
                      onChange={(e) => setAmountTendered(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-sm font-semibold bg-white"
                    />
                  </div>
                  <div className="text-right">
                    <span className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      Change Due
                    </span>
                    <span className="text-sm font-black text-emerald-600">
                      ${changeDue.toFixed(2)}
                    </span>
                  </div>
                </div>
              )}

              <button
                onClick={() =>
                  onPay((unpaidOrders[0] ?? firstOrder).orderId, {
                    orderIds: unpaidOrders.map((o) => o.orderId),
                    paymentMethod: selectedMethod,
                    discountPercentage:
                      discountType === "percentage" ? discountValue : 0,
                    discountAmount: discountAmount,
                    finalTotal: finalTotal,
                    amountTendered:
                      selectedMethod === "cash" ? tenderedNumber : undefined,
                  })
                }
                disabled={isPaying || !isTenderedValid}
                className={`w-full py-4 text-white rounded-2xl font-black shadow-lg active:scale-[0.98] transition-all flex items-center justify-center gap-3 uppercase tracking-wider text-sm ${selectedMethod === "cash"
                    ? "bg-orange-500 shadow-orange-200 hover:bg-orange-600"
                    : "bg-blue-500 shadow-blue-200 hover:bg-blue-600"
                  }`}
              >
                {isPaying ? (
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <Receipt className="w-5 h-5" />
                )}
                <span>
                  Complete {selectedMethod === "cash" ? "Cash" : "E-Wallet"}{" "}
                  Payment
                </span>
              </button>
            </div>
          )}
        </div>
      </div>

      <style jsx global>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #printable-bill,
          #printable-bill * {
            visibility: visible;
          }
          #printable-bill {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            padding: 2cm;
          }
        }
      `}</style>
    </div>
  );
}
