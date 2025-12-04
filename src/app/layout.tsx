import './globals.css'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: '조 배치 프로그램',
  description: '16개 조를 20개 조로 자동 배치',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="ko">
      <body className="bg-gray-50 min-h-screen">{children}</body>
    </html>
  )
}
