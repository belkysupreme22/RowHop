import { Link } from "@farm.js/core";
import type { ReactNode } from "react";
import "./globals.css";
import "./discover.css";
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <title>RowHop · Addis Ababa</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body>
        <header>
          <Link href="/" className="logo">
            <svg aria-hidden="true" viewBox="0 0 30 28" width="26" fill="currentColor">
              <path d="M5 14V7Q5 2 10 2H20Q25 2 25 7V14H22V17H8V14ZM1 13Q1 10 6 12V19H24V12Q29 10 29 13V20Q29 24 25 24V27H21V24H9V27H5V24Q1 24 1 20Z" />
            </svg>
            RowHop
          </Link>
          <nav>
            <Link href="/">Explore</Link>
            <Link href="/tickets">My tickets</Link>
          </nav>
        </header>
        <main>{children}</main>
        <footer>Addis Ababa · Sandbox only</footer>
      </body>
    </html>
  );
}
