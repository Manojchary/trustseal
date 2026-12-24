"use client";
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <div className="mx-auto max-w-md py-12 text-center" role="alert"><h1 className="mb-2">Something went wrong on this page</h1><p className="mb-6 text-muted">Nothing was shared or changed. Try again, and reload the page if it keeps happening.</p><button className="link" onClick={reset}>Try again</button></div>;
}
