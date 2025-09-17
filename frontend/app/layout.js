'use client';

import { Inter } from 'next/font/google';
import './globals.css';
import './styles.css';

const inter = Inter({ subsets: ['latin'] });

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <div className="App">
          {children}
        </div>
      </body>
    </html>
  );
}