export async function expedition<T>(body: Record<string, unknown>): Promise<T> {
  const response = await fetch("/api/explorer", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "The field log is unavailable.");
  return result as T;
}

export function invitationFromLocation(): string | undefined {
  try {
    const incoming = new URLSearchParams(window.location.search).get("spore");
    if (incoming && /^[A-Za-z0-9_-]{32}$/.test(incoming)) {
      try { sessionStorage.setItem("spor.wild.invitation", incoming); } catch { /* the link remains available */ }
      return incoming;
    }
    return sessionStorage.getItem("spor.wild.invitation") ?? undefined;
  } catch {
    return undefined;
  }
}
