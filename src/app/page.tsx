// src/app/page.tsx
"use client";

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/use-auth';
import { Loader2 } from 'lucide-react';

export default function HomePage() {
  const router = useRouter();
  const { currentUser, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading) {
      if (currentUser) {
        router.replace('/diagram');
      } else {
        router.replace('/login');
      }
    }
  }, [currentUser, isLoading, router]);

  return (
    <div
      suppressHydrationWarning
      className="flex min-h-screen flex-col items-center justify-center bg-background"
    >
      <Loader2 className="h-16 w-16 animate-spin text-primary" />
      <p className="mt-4 text-xl text-foreground">Initializing Figmatic...</p>
    </div>
  );
}
