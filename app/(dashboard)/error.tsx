"use client";

import React from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-light-surface dark:bg-dark-surface">
      <Card className="max-w-md w-full p-6 flex flex-col gap-4 text-center items-center">
        <div className="w-11 h-11 rounded-full bg-danger-container text-on-danger-container flex items-center justify-center">
          <AlertTriangle className="w-5 h-5" aria-hidden="true" />
        </div>
        <div>
          <h1 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
            Something went wrong
          </h1>
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
            {error.message || "Unable to load workspace data. Verify your Supabase connection."}
          </p>
        </div>
        <Button onClick={reset}>Try again</Button>
      </Card>
    </div>
  );
}
