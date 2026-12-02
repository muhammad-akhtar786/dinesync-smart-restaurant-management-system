"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { DashboardLayout } from "@/shared/components/layout";
import { useAuth } from "@/shared/components/auth/AuthContext";
import {
  adminReviewsApi,
  type AdminReview,
  type ReviewModerationStatus,
} from "@/shared/lib/api/reviews";
import { Star, Eye, EyeOff, Flag, Trash2 } from "lucide-react";

export default function AdminReviewsPage() {
  const { user, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const [reviews, setReviews] = useState<AdminReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [ratingFilter, setRatingFilter] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login");
    } else if (
      !authLoading &&
      user?.role?.toUpperCase() !== "ADMIN" &&
      user?.role?.toUpperCase() !== "MANAGER"
    ) {
      router.push("/");
    }
  }, [user, authLoading, router]);

  const fetchReviews = useCallback(async () => {
    if (!user) return;
    try {
      setLoading(true);
      setError(null);
      const res = await adminReviewsApi.list({
        status: (statusFilter as ReviewModerationStatus) || undefined,
        rating: ratingFilter ? Number(ratingFilter) : undefined,
      });
      setReviews(res.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load reviews");
    } finally {
      setLoading(false);
    }
  }, [user, statusFilter, ratingFilter]);

  useEffect(() => {
    fetchReviews();
  }, [fetchReviews]);

  const handleModerate = async (
    id: string,
    moderationStatus: ReviewModerationStatus,
  ) => {
    try {
      await adminReviewsApi.moderate(id, { moderationStatus });
      setReviews((prev) =>
        prev.map((r) => (r.id === id ? { ...r, moderationStatus } : r)),
      );
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to update review");
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this review permanently?")) return;
    try {
      await adminReviewsApi.delete(id);
      setReviews((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to delete review");
    }
  };

  if (authLoading || !user) return null;

  return (
    <DashboardLayout>
      <div className="p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Review Management
            </h1>
            <p className="text-sm text-slate-500">
              Moderate customer reviews and ratings for your menu items.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
            >
              <option value="">All Statuses</option>
              <option value="VISIBLE">Visible</option>
              <option value="FLAGGED">Flagged</option>
              <option value="HIDDEN">Hidden</option>
            </select>
            <select
              value={ratingFilter}
              onChange={(e) => setRatingFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
            >
              <option value="">All Ratings</option>
              {[5, 4, 3, 2, 1].map((r) => (
                <option key={r} value={r}>
                  {r} Stars
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
            {error}
          </div>
        )}

        {loading ? (
          <div className="text-center py-12 text-slate-500">
            Loading reviews...
          </div>
        ) : reviews.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-2xl border border-slate-200 text-slate-500">
            No reviews found.
          </div>
        ) : (
          <div className="space-y-3">
            {reviews.map((review) => (
              <div
                key={review.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-slate-900">
                      {review.menuItemName}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-xs font-semibold">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                      {review.rating}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                        review.moderationStatus === "HIDDEN"
                          ? "bg-slate-100 text-slate-600"
                          : review.moderationStatus === "FLAGGED"
                            ? "bg-red-50 text-red-600"
                            : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      {review.moderationStatus}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700">
                    {review.comment || "(No comment)"}
                  </p>
                  <p className="text-xs text-slate-400">
                    By {review.customerName}
                    {review.customerEmail ? ` (${review.customerEmail})` : ""} ·{" "}
                    {new Date(review.createdAt).toLocaleString()}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {review.moderationStatus !== "VISIBLE" && (
                    <button
                      onClick={() => handleModerate(review.id, "VISIBLE")}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-semibold"
                    >
                      <Eye className="w-3.5 h-3.5" /> Show
                    </button>
                  )}
                  {review.moderationStatus !== "HIDDEN" && (
                    <button
                      onClick={() => handleModerate(review.id, "HIDDEN")}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 text-xs font-semibold"
                    >
                      <EyeOff className="w-3.5 h-3.5" /> Hide
                    </button>
                  )}
                  {review.moderationStatus !== "FLAGGED" && (
                    <button
                      onClick={() => handleModerate(review.id, "FLAGGED")}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 text-amber-700 hover:bg-amber-100 text-xs font-semibold"
                    >
                      <Flag className="w-3.5 h-3.5" /> Flag
                    </button>
                  )}
                  <button
                    onClick={() => handleDelete(review.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 text-xs font-semibold"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
