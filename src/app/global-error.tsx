"use client";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en-IN">
      <body style={{ fontFamily: "system-ui, sans-serif", background: "#f7f2ec", color: "#292525", display: "grid", placeItems: "center", minHeight: "100vh", margin: 0 }}>
        <div style={{ textAlign: "center", padding: 24 }}>
          <h1 style={{ fontWeight: 500 }}>We&apos;ll be right back</h1>
          <p>Something unexpected happened. Please try again.</p>
          <button onClick={reset} style={{ marginTop: 16, padding: "12px 24px", background: "#5a1f2b", color: "#fff", border: 0, cursor: "pointer" }}>Try again</button>
        </div>
      </body>
    </html>
  );
}
