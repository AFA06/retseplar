"use client";

import "./globals.css";

/**
 * Shown only when the root layout itself fails, so it has no translations or fonts to lean on: it says the same
 * thing in the site's two main languages.
 */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="uz">
      <body className="flex min-h-dvh items-center justify-center bg-amber-50 px-6 text-center text-amber-950">
        <main>
          <h1 className="font-serif text-3xl font-medium">Nimadir xato ketdi</h1>
          <p className="mt-2 text-amber-900">Что-то пошло не так</p>
          <button type="button" onClick={reset} className="mt-8 h-12 rounded-full bg-amber-700 px-6 font-semibold text-amber-50">
            Qayta urinish · Повторить
          </button>
        </main>
      </body>
    </html>
  );
}
