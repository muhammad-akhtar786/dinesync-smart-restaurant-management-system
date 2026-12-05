"use client";

import { useState } from "react";
import { CartItem } from "@/lib/types";

interface OrderInfoModalProps {
  isOpen: boolean;
  items: CartItem[];
  tableNumber?: string;
  defaultGuestName?: string;
  onClose: () => void;
  onConfirm: (guestName: string, specialInstructions: string) => void;
  isLoading?: boolean;
}

export default function OrderInfoModal({
  isOpen,
  items,
  tableNumber,
  defaultGuestName = "",
  onClose,
  onConfirm,
  isLoading,
}: OrderInfoModalProps) {
  const [guestName, setGuestName] = useState(defaultGuestName);
  const [specialInstructions, setSpecialInstructions] = useState("");
  const [step, setStep] = useState<"info" | "confirmation">("info");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleNext = () => {
    const newErrors: Record<string, string> = {};

    if (!guestName.trim()) {
      newErrors.guestName = "Please enter your name";
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setErrors({});
    setStep("confirmation");
  };

  const handleConfirm = () => {
    onConfirm(guestName, specialInstructions);
  };

  const subtotal = items.reduce(
    (sum, item) =>
      sum +
      (Number(item.totalPrice) || (Number(item.menuItem.price) || 0) * item.quantity),
    0,
  );
  const tax = subtotal * 0.1;
  const total = subtotal + tax;

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-[#1F140E]/45 backdrop-blur-md animate-fade-in p-4 sm:p-6">
      <div
        className="w-full max-w-lg bg-[#FFFDF9] rounded-3xl shadow-[0_24px_64px_rgba(124,45,18,0.28)] overflow-hidden animate-slide-in-up border border-orange-200/80"
      >
        {/* Header */}
        <div className="px-7 py-6 flex justify-between items-center border-b border-orange-200/60 bg-[#FFF8F0]">
          <div className="space-y-1.5">
            <h2 className="text-xl font-extrabold text-[#1F140E] leading-tight tracking-tight">
              {step === "info" ? "Guest Details" : "Review Order"}
            </h2>
            <div className="flex items-center gap-2">
              <div className="px-2.5 py-0.5 bg-orange-100 rounded-md text-[10px] font-bold uppercase tracking-wider text-orange-800">
                {step === "info" ? "Step 1 of 2" : "Step 2 of 2"}
              </div>
              <div className="h-1.5 w-14 bg-orange-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-orange-600 transition-all duration-300 ease-out"
                  style={{ width: step === "info" ? "50%" : "100%" }}
                />
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="w-10 h-10 rounded-xl bg-orange-50 text-orange-700 border border-orange-200 flex items-center justify-center hover:bg-orange-600 hover:text-white transition-colors"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>

        <div className="max-h-[65vh] overflow-y-auto overscroll-contain px-7 py-6 scrollbar-hidden">
          {step === "info" ? (
            <div className="space-y-10">
              {/* Input Fields Group */}
              <div className="space-y-8">
                {/* Guest Name Section */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between px-1">
                    <label className="text-[10px] font-black uppercase tracking-[0.2em] text-[#7A6355]">Full Name</label>
                    {errors.guestName && (
                      <span className="text-[9px] font-black text-red-500 uppercase tracking-wider animate-pulse">
                        {errors.guestName}
                      </span>
                    )}
                  </div>
                  <div className="relative group">
                    <input
                      type="text"
                      value={guestName}
                      onChange={(e) => {
                        setGuestName(e.target.value);
                        if (errors.guestName) setErrors({ ...errors, guestName: "" });
                      }}
                      placeholder="e.g. John Doe"
                      className={`w-full h-16 bg-white border-2 ${errors.guestName ? "border-red-200 ring-4 ring-red-50" : "border-slate-100 focus:border-slate-900 shadow-sm"} rounded-[24px] px-7 text-sm font-bold text-slate-900 placeholder:text-slate-400/60 transition-all duration-300 outline-none`}
                    />
                    <div className={`absolute right-6 top-1/2 -translate-y-1/2 transition-colors ${guestName ? "text-slate-900" : "text-slate-300"}`}>
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
                    </div>
                  </div>
                </div>

                {/* Special Instructions Section */}
                <div className="space-y-3">
                  <label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500 px-1">Special Requests</label>
                  <textarea
                    value={specialInstructions}
                    onChange={(e) => setSpecialInstructions(e.target.value)}
                    placeholder="Any allergies or special requests for the chef?"
                    rows={3}
                    className="w-full bg-white border-2 border-slate-100 focus:border-slate-900 rounded-[24px] p-7 text-sm font-bold text-slate-900 placeholder:text-slate-400/60 transition-all duration-300 outline-none resize-none shadow-sm"
                  />
                </div>
              </div>

              {/* Table Status Card */}
              <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200/80 flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-800 shadow-xs">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                  </div>
                  <div>
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-0.5">Table Session</h4>
                    <p className="text-base font-extrabold text-slate-900">Table {tableNumber || "Verified"}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 px-3 py-1 bg-emerald-50 rounded-full border border-emerald-200">
                  <div className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                  <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider">Active</span>
                </div>
              </div>

              {/* Primary Action */}
              <button
                onClick={handleNext}
                disabled={isLoading}
                className="w-full py-4 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl font-bold uppercase tracking-wider text-xs shadow-sm active:scale-[0.99] transition-colors flex items-center justify-center gap-3 disabled:opacity-50 group"
              >
                <span>Review Selection</span>
                <svg className="w-4 h-4 transition-transform group-hover:translate-x-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                </svg>
              </button>
            </div>
          ) : (
            <div className="space-y-10">
              {/* Order Recap list */}
              <div className="space-y-5">
                <span className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 px-1">Items Batch</span>
                <div className="space-y-3">
                  {items.map((item) => (
                    <div key={item.id} className="p-5 bg-slate-50 rounded-[28px] border border-slate-100 flex justify-between items-center transition-all hover:bg-white hover:shadow-md">
                      <div className="flex items-center gap-5">
                        <div className="w-10 h-10 rounded-xl bg-white border border-slate-100 flex items-center justify-center text-sm font-black text-slate-900 shadow-sm">
                          {item.quantity}
                        </div>
                        <div>
                          <p className="text-sm font-bold text-slate-900 leading-tight">{item.menuItem.name}</p>
                          {item.modifiers.length > 0 && (
                            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mt-1">
                              {item.modifiers.map(m => m.optionName).join(", ")}
                            </p>
                          )}
                        </div>
                      </div>
                      <span className="text-sm font-black text-slate-900 tracking-tight tabular-nums">
                        ${(Number(item.totalPrice) || item.menuItem.price * item.quantity).toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Summary Dashboard Card */}
              <div className="p-6 bg-slate-900 rounded-2xl text-white space-y-5 relative overflow-hidden">
                <div className="space-y-2.5 text-slate-300">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-semibold uppercase tracking-wider">Subtotal</span>
                    <span className="text-xs font-bold tabular-nums">${subtotal.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-semibold uppercase tracking-wider">Service Tax (10%)</span>
                    <span className="text-xs font-bold tabular-nums">${tax.toFixed(2)}</span>
                  </div>
                </div>

                <div className="pt-4 border-t border-white/15 flex justify-between items-end">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400 block mb-1">Total Amount</span>
                    <h3 className="text-3xl font-extrabold tracking-tight tabular-nums">${total.toFixed(2)}</h3>
                  </div>
                  <div className="w-11 h-11 rounded-xl bg-white/10 flex items-center justify-center border border-white/15 text-emerald-400">
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" /></svg>
                  </div>
                </div>
              </div>

              {/* Dual Action Grid */}
              <div className="flex gap-3">
                <button
                  onClick={() => setStep("info")}
                  className="flex-1 py-4 rounded-2xl bg-slate-100 text-xs font-bold uppercase tracking-wider text-slate-700 hover:bg-slate-200 transition-colors"
                >
                  Edit
                </button>
                <button
                  onClick={handleConfirm}
                  disabled={isLoading}
                  className="flex-[2] py-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl font-bold uppercase tracking-wider text-xs shadow-sm transition-colors flex items-center justify-center gap-2.5 disabled:opacity-50"
                >
                  {isLoading ? (
                    <div className="flex items-center justify-center gap-2.5">
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Submitting...</span>
                    </div>
                  ) : (
                    <>
                      <span>Confirm Order</span>
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M13 5l7 7-7 7M5 5l7 7-7 7" /></svg>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
