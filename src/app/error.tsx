"use client";
export default function Error({ reset }: { reset: () => void }) {
  return <main className="p-10"><h1 className="text-xl font-semibold">Something went wrong</h1><p className="my-2 text-sm">The action could not be completed. You may not have permission, or the server is unavailable.</p><button className="btn" onClick={reset}>Try again</button></main>;
}
