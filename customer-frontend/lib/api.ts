import { MenuResponse, MenuItem, Order } from "./types";
import { getMenuFromCache, setMenuInCache } from "./menu-cache";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

// Helper function to make API requests
async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<T> {
  const url = `${API_BASE_URL}${endpoint}`;

  const defaultHeaders: HeadersInit = {
    "Content-Type": "application/json",
  };

  // Log the request for debugging
  console.log(`🌐 API Request: ${options.method || "GET"} ${url}`);
  if (options.body) {
    console.log(`📦 Request body:`, JSON.parse(options.body as string));
  }

  const response = await fetch(url, {
    ...options,
    headers: {
      ...defaultHeaders,
      ...options.headers,
    },
    // Default caching for GET requests in Next.js
    ...(options.method === "GET" || !options.method
      ? { next: { revalidate: 300 } } // Cache for 5 minutes
      : {}),
  });

  if (!response.ok) {
    let errorDetails;
    const responseText = await response.text();
    try {
      errorDetails = JSON.parse(responseText);
    } catch {
      errorDetails = { message: responseText || "Request failed" };
    }

    console.error(`❌ API Error [${response.status}] ${url}:`, errorDetails);
    console.error(`📄 Response text:`, responseText);

    // Handle NestJS error format
    let errorMessage =
      errorDetails.error ||
      errorDetails.message ||
      `HTTP error! status: ${response.status}`;

    const messageLower =
      errorDetails.message?.toLowerCase() ||
      errorDetails.error?.toLowerCase() ||
      "";

    // For authentication/login errors - "Invalid credentials" error
    if (
      response.status === 400 &&
      messageLower.includes("invalid credentials")
    ) {
      errorMessage =
        "Invalid email or password. Please check your credentials.";
    }
    // For password change errors
    else if (
      response.status === 401 &&
      messageLower.includes("current password")
    ) {
      errorMessage = "Current password is incorrect";
    } else if (
      response.status === 400 &&
      messageLower.includes("password does not meet")
    ) {
      errorMessage = "New password does not meet complexity requirements";
    } else if (
      response.status === 400 &&
      messageLower.includes("cannot change password for google")
    ) {
      errorMessage = "Cannot change password for Google login accounts";
    } else if (
      response.status === 400 &&
      messageLower.includes("account does not have a password")
    ) {
      errorMessage =
        "Account does not have a password. Please use forgot password to set one.";
    } else if (
      response.status === 400 &&
      messageLower.includes("new password must be different")
    ) {
      errorMessage = "New password must be different from current password";
    }
    // For signup errors
    else if (
      response.status === 400 &&
      messageLower.includes("email already exists")
    ) {
      errorMessage =
        "An account with this email already exists. Please try logging in instead.";
    }

    throw new Error(errorMessage);
  }

  return response.json();
}

// Auth API
export const authApi = {
  customerLogin: (email: string, password: string) =>
    apiRequest("/auth/customer/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),

  customerSignup: (data: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    tableToken?: string;
  }) =>
    apiRequest("/auth/customer/signup", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  verifyEmail: (token: string) =>
    apiRequest("/auth/verify-email", {
      method: "POST",
      body: JSON.stringify({ token }),
    }),

  resendVerificationEmail: (email: string) =>
    apiRequest("/auth/resend-verification-email", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),

  forgotPassword: (email: string, tableToken?: string) =>
    apiRequest("/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email, tableToken }),
    }),

  resetPassword: (token: string, password: string) =>
    apiRequest("/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ token, password }),
    }),

  getGoogleAuthUrl: (params: { token?: string; redirect?: string }) => {
    const queryParams = new URLSearchParams(
      params as Record<string, string>,
    ).toString();
    return `${API_BASE_URL}/auth/customer/google?${queryParams}`;
  },
};

// Menu API
export const menuApi = {
  getMenu: async (
    token: string,
    params?: {
      q?: string;
      categoryId?: string;
      sort?: string;
      chefRecommended?: boolean;
      page?: number;
      limit?: number;
    },
  ) => {
    // Try to get from cache first
    const cacheParams = {
      token,
      q: params?.q,
      categoryId: params?.categoryId,
      sort: params?.sort,
      chefRecommended: params?.chefRecommended,
      page: params?.page,
    };

    const cachedData = getMenuFromCache(cacheParams);
    if (cachedData) {
      return cachedData;
    }

    const queryParams = new URLSearchParams();
    queryParams.set("token", token);
    if (params?.q) queryParams.set("q", params.q);
    if (params?.categoryId) queryParams.set("categoryId", params.categoryId);
    if (params?.sort) queryParams.set("sort", params.sort);
    if (params?.chefRecommended !== undefined) {
      queryParams.set("chefRecommended", String(params.chefRecommended));
    }
    if (params?.page) queryParams.set("page", String(params.page));
    if (params?.limit) queryParams.set("limit", String(params.limit));

    const response = await apiRequest<MenuResponse>(
      `/api/menu?${queryParams.toString()}`,
    );

    // Save to cache if successful
    if (response.success) {
      setMenuInCache(cacheParams, response);
    }

    return response;
  },

  getMenuItem: async (id: string, token: string) => {
    return apiRequest<MenuItem>(`/api/menu/items/${id}?token=${token}`);
  },

  getPhotoUrl: (url?: string) => {
    if (!url) return "";
    if (url.startsWith("http")) return url;
    if (url.startsWith("data:")) return url;
    return `${API_BASE_URL}${url}`;
  },

  getItemPhoto: (photoId: string) =>
    `${API_BASE_URL}/api/menu-item-photo/${photoId}`,
};

// Customer profile API
export const profileApi = {
  getProfile: (authToken: string) =>
    apiRequest("/profile", {
      headers: {
        Authorization: `Bearer ${authToken}`,
      },
    }),

  updateProfile: (
    authToken: string,
    data: {
      firstName?: string;
      lastName?: string;
      phoneNumber?: string;
      dateOfBirth?: string;
    },
  ) =>
    apiRequest("/profile", {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(data),
    }),

  updatePassword: (
    authToken: string,
    data: {
      currentPassword: string;
      newPassword: string;
    },
  ) =>
    apiRequest("/profile/password", {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(data),
    }),

  uploadPhoto: async (authToken: string, file: File) => {
    const formData = new FormData();
    formData.append("file", file);

    const response = await fetch(`${API_BASE_URL}/profile/picture`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${authToken}`,
      },
      body: formData,
    });

    if (!response.ok) {
      const error = await response
        .json()
        .catch(() => ({ message: "Upload failed" }));
      throw new Error(error.message);
    }

    return response.json();
  },
};

// Reviews API
export const reviewApi = {
  getItemReviews: (
    menuItemId: string,
    restaurantId: string,
    params?: {
      page?: number;
      limit?: number;
    },
  ) => {
    const queryParams = new URLSearchParams();
    queryParams.set("restaurantId", restaurantId);
    if (params?.page) queryParams.set("page", String(params.page));
    if (params?.limit) queryParams.set("limit", String(params.limit));

    return apiRequest(
      `/api/reviews/item/${menuItemId}?${queryParams.toString()}`,
    );
  },

  getAverageRating: (menuItemId: string, restaurantId: string) => {
    const queryParams = new URLSearchParams();
    queryParams.set("restaurantId", restaurantId);

    return apiRequest(
      `/api/reviews/item/${menuItemId}/rating?${queryParams.toString()}`,
    );
  },

  createReview: (
    authToken: string,
    data: {
      menuItemId: string;
      rating: number;
      comment?: string;
      orderId?: string;
    },
  ) =>
    apiRequest("/api/reviews", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(data),
    }),

  deleteReview: (reviewId: string, authToken: string) =>
    apiRequest(`/api/reviews/${reviewId}`, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${authToken}`,
      },
    }),

  updateReview: (
    reviewId: string,
    authToken: string,
    data: {
      rating?: number;
      comment?: string;
    },
  ) =>
    apiRequest(`/api/reviews/${reviewId}`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(data),
    }),
};
function normalizeStoredToken(value?: string | null): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed || trimmed === "null" || trimmed === "undefined") {
    return undefined;
  }
  return trimmed;
}

function getOrderAuthHeaders(
  authToken?: string,
  tableToken?: string,
): Record<string, string> {
  const headers: Record<string, string> = {};
  const resolvedAuthToken =
    normalizeStoredToken(authToken) ??
    (typeof window !== "undefined"
      ? normalizeStoredToken(sessionStorage.getItem("smart_restaurant_auth"))
      : undefined);
  const resolvedTableToken =
    normalizeStoredToken(tableToken) ??
    (typeof window !== "undefined"
      ? normalizeStoredToken(sessionStorage.getItem("smart_restaurant_qr_token"))
      : undefined);

  if (resolvedAuthToken) {
    headers.Authorization = `Bearer ${resolvedAuthToken}`;
  }
  if (resolvedTableToken) {
    headers["X-Table-Token"] = resolvedTableToken;
  }
  return headers;
}

// Order API
export const orderApi = {
  createOrder: (data: any, authToken?: string, tableToken?: string) =>
    apiRequest<{ success: boolean; data: Order }>("/api/orders", {
      method: "POST",
      headers: getOrderAuthHeaders(authToken, tableToken),
      body: JSON.stringify(data),
    }),

  getOrderByOrderId: (
    orderId: string,
    authToken?: string,
    tableToken?: string,
  ) =>
    apiRequest<Order>(`/api/orders/by-orderId/${orderId}`, {
      method: "GET",
      headers: getOrderAuthHeaders(authToken, tableToken),
    }),

  getOrderById: (id: number, authToken?: string, tableToken?: string) =>
    apiRequest<Order>(`/api/orders/${id}`, {
      method: "GET",
      headers: getOrderAuthHeaders(authToken, tableToken),
    }),

  updateOrder: (
    id: number,
    data: any,
    authToken?: string,
    tableToken?: string,
  ) =>
    apiRequest(`/api/orders/${id}`, {
      method: "PUT",
      headers: getOrderAuthHeaders(authToken, tableToken),
      body: JSON.stringify(data),
    }),

  updateOrderByOrderId: (
    orderId: string,
    data: any,
    authToken?: string,
    tableToken?: string,
  ) =>
    apiRequest(`/api/orders/by-orderId/${orderId}`, {
      method: "PUT",
      headers: getOrderAuthHeaders(authToken, tableToken),
      body: JSON.stringify(data),
    }),

  markAsPaid: (
    orderId: string,
    paymentData: any,
    authToken?: string,
    tableToken?: string,
  ) =>
    apiRequest(`/api/orders/by-orderId/${orderId}/mark-paid`, {
      method: "PUT",
      headers: getOrderAuthHeaders(authToken, tableToken),
      body: JSON.stringify(paymentData),
    }),

  requestBill: (orderId: string, authToken?: string, tableToken?: string) =>
    apiRequest(`/api/orders/by-orderId/${orderId}/request-bill`, {
      method: "PUT",
      headers: getOrderAuthHeaders(authToken, tableToken),
    }),

  getOrderHistory: (customerId: string, authToken?: string) =>
    apiRequest(`/api/orders/history/${customerId}`, {
      method: "GET",
      headers: getOrderAuthHeaders(authToken),
    }),

  getOrdersByTable: (
    tableId: string,
    authToken?: string,
    tableToken?: string,
  ) =>
    apiRequest(`/api/orders/table/${tableId}`, {
      method: "GET",
      headers: getOrderAuthHeaders(authToken, tableToken),
    }),

  getOrdersByCustomer: (customerId: string, authToken?: string) =>
    apiRequest(`/api/orders/customer/${customerId}`, {
      method: "GET",
      headers: getOrderAuthHeaders(authToken),
    }),
};

// VNPay API
export const vnpayApi = {
  createPayment: (data: {
    orderIds: string[];
    totalAmount: number;
    returnUrl: string;
  }) =>
    apiRequest<{ success: boolean; paymentUrl: string }>(
      "/api/vnpay/create-payment",
      {
        method: "POST",
        body: JSON.stringify(data),
      },
    ),

  verifyReturn: (queryParams: string) =>
    apiRequest<{
      success: boolean;
      message: string;
      orderIds?: string[];
      customOrderIds?: string[];
    }>(`/api/vnpay/vnpay-return?${queryParams}`, {
      method: "GET",
    }),
};

// Safepay / Provider-independent Payments API
export interface PaymentCapabilities {
  provider: string;
  environment: string;
  card: boolean;
  raast: boolean;
  raastReason?: string;
}

export interface CreatePaymentResponse {
  paymentId: string;
  orderId: string;
  trackerToken: string;
  checkoutUrl: string;
  amount: number;
  currency: string;
  method: "card" | "raast";
  status: string;
}

export interface PaymentStatusResponse {
  paymentId: string;
  orderId: string;
  provider: string;
  method: string;
  amount: number;
  currency: string;
  status: "PENDING" | "PROCESSING" | "PAID" | "FAILED" | "EXPIRED" | "REFUNDED";
  paidAt: string | null;
  orderPaid: boolean;
}

export const paymentsApi = {
  getCapabilities: () =>
    apiRequest<PaymentCapabilities>("/payments/capabilities", {
      method: "GET",
      cache: "no-store",
    }),

  createPayment: (
    data: {
      orderId: string;
      method?: "card" | "raast";
      redirectUrl?: string;
      cancelUrl?: string;
    },
    authToken?: string,
    tableToken?: string,
  ) =>
    apiRequest<CreatePaymentResponse>("/payments/create", {
      method: "POST",
      headers: {
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        ...(tableToken ? { "x-table-token": tableToken } : {}),
      },
      body: JSON.stringify(data),
    }),

  getStatus: (paymentId: string, authToken?: string, tableToken?: string) =>
    apiRequest<PaymentStatusResponse>(`/payments/${paymentId}/status`, {
      method: "GET",
      cache: "no-store",
      headers: {
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        ...(tableToken ? { "x-table-token": tableToken } : {}),
      },
    }),
};

export interface CustomerNotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  orderId?: string | null;
  assistanceRequestId?: string | null;
  isRead: boolean;
  createdAt: string;
}

export const notificationsApi = {
  getAll: (authToken?: string, tableToken?: string) =>
    apiRequest<{
      success: boolean;
      data: CustomerNotificationItem[];
      unreadCount: number;
    }>("/api/notifications", {
      method: "GET",
      cache: "no-store",
      headers: getOrderAuthHeaders(authToken, tableToken),
    }),

  markAsRead: (id: string, authToken?: string, tableToken?: string) =>
    apiRequest<{ success: boolean; data: CustomerNotificationItem }>(
      `/api/notifications/${id}/read`,
      {
        method: "PUT",
        headers: getOrderAuthHeaders(authToken, tableToken),
      },
    ),

  markAllAsRead: (authToken?: string, tableToken?: string) =>
    apiRequest<{ success: boolean; message: string }>(
      "/api/notifications/read-all",
      {
        method: "PUT",
        headers: getOrderAuthHeaders(authToken, tableToken),
      },
    ),
};
