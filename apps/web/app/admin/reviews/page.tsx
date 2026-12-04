"use client";

import React, { useEffect, useState } from "react";
import { Star } from "lucide-react";
import { toast } from "sonner";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { ADMIN_NAV_ITEMS } from "@/components/dashboards/admin-nav";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/states";
import { apiFetch } from "@/lib/api";
import { formatDate } from "@/lib/utils";

interface AdminReview {
  id: string;
  reviewerName: string;
  reviewerRole: string;
  reviewerEmail?: string | null;
  rating: number;
  comment: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  isFeatured: boolean;
  createdAt: string;
  course?: { id: string; title: string } | null;
  user?: { id: string; fullName: string; email: string } | null;
}

export default function AdminReviewsPage() {
  const [reviews, setReviews] = useState<AdminReview[]>([]);
  const [loading, setLoading] = useState(true);

  async function loadReviews() {
    try {
      const res = await apiFetch<AdminReview[]>("/reviews/admin/all");
      setReviews(res.data || []);
    } catch (err: any) {
      toast.error(err.message || "Could not load reviews");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReviews();
  }, []);

  async function changeStatus(review: AdminReview, status: "APPROVED" | "REJECTED") {
    try {
      await apiFetch(`/reviews/${review.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      toast.success(status === "APPROVED" ? "Review approved" : "Review rejected");
      await loadReviews();
    } catch (err: any) {
      toast.error(err.message || "Could not update review");
    }
  }

  async function toggleFeatured(review: AdminReview) {
    try {
      await apiFetch(`/reviews/${review.id}/feature`, {
        method: "PATCH",
        body: JSON.stringify({ isFeatured: !review.isFeatured }),
      });
      toast.success(review.isFeatured ? "Review removed from homepage" : "Review featured on homepage");
      await loadReviews();
    } catch (err: any) {
      toast.error(err.message || "Could not update review");
    }
  }

  async function deleteReview(review: AdminReview) {
    if (!window.confirm(`Delete the review by ${review.reviewerName}?`)) return;
    try {
      await apiFetch(`/reviews/${review.id}`, { method: "DELETE" });
      toast.success("Review deleted");
      await loadReviews();
    } catch (err: any) {
      toast.error(err.message || "Could not delete review");
    }
  }

  return (
    <DashboardShell roleRequired="ADMIN" navItems={ADMIN_NAV_ITEMS} title="Student Review Moderation">
      <Card>
        <CardHeader>
          <CardTitle>Student Reviews ({reviews.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)}
            </div>
          ) : reviews.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No student reviews yet.</p>
          ) : (
            <div className="space-y-4">
              {reviews.map((review) => (
                <div key={review.id} className="rounded-xl border border-border p-4">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold text-foreground">{review.reviewerName}</p>
                        <Badge
                          variant={
                            review.status === "APPROVED"
                              ? "cyan"
                              : review.status === "REJECTED"
                                ? "destructive"
                                : "outline"
                          }
                        >
                          {review.status}
                        </Badge>
                        {review.isFeatured ? <Badge variant="default">Featured</Badge> : null}
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {review.reviewerRole}
                        {review.course ? ` · ${review.course.title}` : ""}
                        {" · "}
                        {formatDate(review.createdAt)}
                      </p>
                      <div className="mt-2 flex items-center gap-0.5 text-amber-400">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star
                            key={star}
                            className={`h-4 w-4 ${star <= review.rating ? "fill-current" : "text-muted"}`}
                          />
                        ))}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {review.status !== "APPROVED" ? (
                        <Button size="sm" variant="accent" onClick={() => changeStatus(review, "APPROVED")}>
                          Approve
                        </Button>
                      ) : null}
                      {review.status !== "REJECTED" ? (
                        <Button size="sm" variant="outline" onClick={() => changeStatus(review, "REJECTED")}>
                          Reject
                        </Button>
                      ) : null}
                      {review.status === "APPROVED" ? (
                        <Button size="sm" variant="outline" onClick={() => toggleFeatured(review)}>
                          {review.isFeatured ? "Unfeature" : "Feature"}
                        </Button>
                      ) : null}
                      <Button size="sm" variant="destructive" onClick={() => deleteReview(review)}>
                        Delete
                      </Button>
                    </div>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-foreground">{review.comment}</p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </DashboardShell>
  );
}
