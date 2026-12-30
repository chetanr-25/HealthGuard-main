import type { Metadata } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import { ClerkProvider } from '@clerk/nextjs'
import { SupabaseAuthSync } from '@/components/auth/supabase-auth-sync'
import { PageTransition } from '@/components/ui/page-transition'
import './globals.css'

const _geist = Geist({ subsets: ["latin"] });
const _geistMono = Geist_Mono({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: 'HealthGuard AI - Your Personal Health Guardian',
  description: 'Advanced AI-powered health management platform for pregnancy and wellness tracking',
  generator: 'Next.js',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <ClerkProvider>
      <SupabaseAuthSync />
      <html lang="en">
        <body className={`font-sans antialiased`}>
          <PageTransition>
            {children}
          </PageTransition>
          <Analytics />
        </body>
      </html>
    </ClerkProvider>
  )
}
