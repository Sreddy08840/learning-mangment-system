"use client";

import React, { useEffect, useState } from "react";
import { CreditCard } from "lucide-react";
import { toast } from "sonner";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { ADMIN_NAV_ITEMS } from "@/components/dashboards/admin-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { apiFetch } from "@/lib/api";
import { formatCurrency, formatDateTime } from "@/lib/utils";

interface PaymentRecord {
  id: string;
  amount: string | number;
  currency: string;
  status: string;
  razorpayOrderId: string;
  razorpayPaymentId?: string | null;
  createdAt: string;
  student: { fullName: string; email: string };
  course: { title: string };
}

export default function AdminPaymentsPage() {
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [totalRevenue, setTotalRevenue] = useState(0);
  const [loading, setLoading] = useState(true);

  async function loadPayments() {
    setLoading(true);
    try {
      const res = (await apiFetch<PaymentRecord[]>("/admin/payments")) as any;
      setPayments(res.data || []);
      setTotalRevenue(res.summary?.totalPaidRevenue || 0);
    } catch {
      toast.error("Failed to load payment records");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPayments();
  }, []);

  async function handleRefund(paymentId: string) {
    try {
      await apiFetch(`/admin/payments/${paymentId}/refund`, { method: "POST" });
      toast.success("Refund issued");
      loadPayments();
    } catch (err: any) {
      toast.error(err.message || "Refund could not be processed");
    }
  }

  return (
    <DashboardShell roleRequired="ADMIN" navItems={ADMIN_NAV_ITEMS} title="Payments & Revenue">
      <Card className="mb-6">
        <CardContent className="flex items-center justify-between p-6">
          <div>
            <p className="text-xs font-semibold uppercase text-muted-foreground">
              Total Verified Revenue
            </p>
            <p className="mt-1 text-3xl font-extrabold text-brand-navy dark:text-white">
              {formatCurrency(totalRevenue, "INR")}
            </p>
          </div>
          <CreditCard className="h-8 w-8 text-brand-blue" />
        </CardContent>
      </Card>

      {loading ? (
        <Skeleton className="h-64" />
      ) : payments.length === 0 ? (
        <EmptyState
          icon={CreditCard}
          title="No transactions recorded"
          description="Razorpay course purchases will appear here once processed."
        />
      ) : (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
                  <th className="p-4">Student</th>
                  <th className="p-4">Course</th>
                  <th className="p-4">Order / Payment ID</th>
                  <th className="p-4">Amount</th>
                  <th className="p-4">Status</th>
                  <th className="p-4">Date</th>
                  <th className="p-4 text-right">Refund</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="p-4">
                      <p className="font-semibold">{p.student.fullName}</p>
                      <p className="text-xs text-muted-foreground">{p.student.email}</p>
                    </td>
                    <td className="p-4 font-medium">{p.course.title}</td>
                    <td className="p-4 font-mono text-xs text-muted-foreground">
                      <div>{p.razorpayOrderId}</div>
                      {p.razorpayPaymentId ? <div>{p.razorpayPaymentId}</div> : null}
                    </td>
                    <td className="p-4 font-bold">{formatCurrency(p.amount, p.currency)}</td>
                    <td className="p-4">
                      <Badge
                        variant={
                          p.status === "PAID"
                            ? "success"
                            : p.status === "REFUNDED"
                              ? "warning"
                              : "destructive"
                        }
                      >
                        {p.status}
                      </Badge>
                    </td>
                    <td className="p-4 text-xs text-muted-foreground">
                      {formatDateTime(p.createdAt)}
                    </td>
                    <td className="p-4 text-right">
                      {p.status === "PAID" ? (
                        <Button size="sm" variant="outline" onClick={() => handleRefund(p.id)}>
                          Issue Refund
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </DashboardShell>
  );
}
