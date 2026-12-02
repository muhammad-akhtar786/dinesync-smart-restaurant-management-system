import { apiClient } from "./client";

export interface ManagedCustomer {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  fullName: string;
  phoneNumber?: string;
  isEmailVerified: boolean;
  status: "ACTIVE" | "SUSPENDED";
  createdAt: string;
  ordersCount: number;
  totalSpent: number;
  lastOrderAt?: string;
}

export interface ManagedCustomerDetail extends ManagedCustomer {
  recentOrders: Array<{
    id: number;
    orderId: string;
    tableNumber?: string;
    status: string;
    total: number;
    isPaid: boolean;
    createdAt: string;
  }>;
}

export const customersApi = {
  list: async (params?: {
    search?: string;
    status?: "ACTIVE" | "SUSPENDED";
  }): Promise<ManagedCustomer[]> => {
    const response = await apiClient.get("/api/admin/users/customers", {
      params,
    });
    return response.data;
  },

  getById: async (id: string): Promise<ManagedCustomerDetail> => {
    const response = await apiClient.get(`/api/admin/users/customers/${id}`);
    return response.data;
  },

  toggleSuspend: async (
    id: string,
  ): Promise<{ id: string; status: "ACTIVE" | "SUSPENDED" }> => {
    const response = await apiClient.patch(
      `/api/admin/users/customers/${id}/suspend`,
    );
    return response.data;
  },
};
