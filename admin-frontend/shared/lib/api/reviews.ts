import { apiClient } from "./client";

export type ReviewModerationStatus = "VISIBLE" | "HIDDEN" | "FLAGGED";

export interface AdminReview {
  id: string;
  restaurantId: string;
  customerId: string;
  customerName: string;
  customerEmail?: string;
  menuItemId: string;
  menuItemName: string;
  orderId?: string | null;
  rating: number;
  comment?: string | null;
  moderationStatus: ReviewModerationStatus;
  moderationNote?: string | null;
  createdAt: string;
}

export interface AdminReviewsResponse {
  data: AdminReview[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export const adminReviewsApi = {
  list: async (params?: {
    page?: number;
    limit?: number;
    status?: ReviewModerationStatus;
    rating?: number;
  }): Promise<AdminReviewsResponse> => {
    const response = await apiClient.get("/api/reviews/admin", { params });
    return response.data;
  },

  moderate: async (
    id: string,
    payload: { moderationStatus: ReviewModerationStatus; moderationNote?: string },
  ): Promise<AdminReview> => {
    const response = await apiClient.patch(
      `/api/reviews/admin/${id}/moderate`,
      payload,
    );
    return response.data;
  },

  delete: async (id: string): Promise<void> => {
    await apiClient.delete(`/api/reviews/admin/${id}`);
  },
};
