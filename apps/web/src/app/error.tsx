"use client";
export default function ErrorPage() {
  return (
    <section role="alert">
      <h1>We couldn’t open this page</h1>
      <p>Your draft stays in this tab.</p>
      <button type="button" onClick={() => location.reload()}>
        Try again
      </button>
    </section>
  );
}
