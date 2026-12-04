"use client";

export default function Error({ retry }: { retry: () => void }) {
  return <main className="wrap registry">
    <div className="route-message">
      <h1>The trail broke</h1>
      <p>This page couldn’t open. Give it another try.</p>
      <button className="primary" onClick={retry}>Try again</button>
    </div>
  </main>;
}
