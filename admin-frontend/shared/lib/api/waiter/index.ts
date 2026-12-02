import type {
  Order,
  AcceptOrderDto,
  RejectOrderDto,
} from "../../../types/order";
import type { Table } from "../../../types/table";
import { apiClient } from "../client";

export async function getMyPendingOrders(): Promise<Order[]> {
  const response = await apiClient.get("/api/waiter/orders/pending");
  return response.data;
}

export async function acceptOrder(
  orderId: string,
  data: AcceptOrderDto,
): Promise<Order> {
  // Ensure data has version field
  if (data.version === undefined || data.version === null) {
    throw new Error("Order version is required for accept operation");
  }
  const response = await apiClient.put(
    `/api/waiter/orders/${orderId}/accept`,
    data,
  );
  return response.data;
}

export async function rejectOrder(
  orderId: string,
  data: RejectOrderDto,
): Promise<Order> {
  const response = await apiClient.put(
    `/api/waiter/orders/${orderId}/reject`,
    data,
  );
  return response.data;
}

export async function sendToKitchen(orderId: string): Promise<Order> {
  const response = await apiClient.put(
    `/api/waiter/orders/${orderId}/send-to-kitchen`,
    {},
  );
  return response.data;
}

export async function serveOrder(orderId: string): Promise<Order> {
  const response = await apiClient.put(`/api/waiter/orders/${orderId}/serve`);
  return response.data;
}

export async function markAsPaid(
  orderId: string,
  paymentData?: any,
): Promise<Order> {
  if (
    paymentData?.orderIds &&
    Array.isArray(paymentData.orderIds) &&
    paymentData.orderIds.length > 1
  ) {
    const response = await apiClient.put("/api/waiter/billing/reconcile", {
      orderIds: paymentData.orderIds,
      paymentMethod: paymentData.paymentMethod || "cash",
      amountTendered: paymentData.amountTendered,
      discountPercentage: paymentData.discountPercentage,
    });
    return response.data.orders?.[0] ?? response.data;
  }

  const response = await apiClient.put(
    `/api/waiter/orders/${orderId}/mark-paid`,
    paymentData,
  );
  return response.data;
}

export async function getOrderInvoice(orderId: string) {
  const response = await apiClient.get(`/api/waiter/orders/${orderId}/invoice`);
  return response.data;
}

export async function deleteOrder(orderId: string | number): Promise<void> {
  const idStr = String(orderId).trim();
  const path = /^\d+$/.test(idStr)
    ? `/api/orders/${idStr}`
    : `/api/orders/by-orderId/${idStr}`;
  await apiClient.delete(path);
}

export async function getMyAssignedTables(): Promise<Table[]> {
  const response = await apiClient.get("/api/waiter/tables/assigned");
  return response.data;
}
