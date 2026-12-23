import { getSession } from "next-auth/react";

/** Fetch a protected file with the sign-in token. */
export async function fetchProtected(path: string): Promise<{ blob: Blob; name: string | null }> {
  const session = await getSession();
  const r = await fetch(`/api${path}`, {
    headers: session?.accessToken ? { authorization: `Bearer ${session.accessToken}` } : {},
    cache: "no-store",
  });
  if (!r.ok) {
    let message = "Could not get the file.";
    try {
      message = (await r.json()).message || message;
    } catch {
      /* not JSON */
    }
    throw new Error(message);
  }
  const cd = r.headers.get("content-disposition") || "";
  const star = /filename\*=UTF-8''([^;]+)/i.exec(cd);
  const plain = /filename="?([^";]+)"?/i.exec(cd);
  const name = star ? decodeURIComponent(star[1]) : plain ? plain[1] : null;
  return { blob: await r.blob(), name };
}

/** Save a protected file to the computer. */
export async function downloadProtected(path: string, fallbackName: string) {
  const { blob, name } = await fetchProtected(path);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name || fallbackName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Open a protected file in a new tab (PDF and pictures). */
export async function openProtected(path: string) {
  // Open the tab first, so the browser doesn't block it as a pop-up
  const tab = window.open("", "_blank");
  try {
    const { blob } = await fetchProtected(path);
    const url = URL.createObjectURL(blob);
    if (tab) tab.location.href = url;
    else window.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (e) {
    tab?.close();
    throw e;
  }
}
