import apiClient, { unwrapResponse } from "./apiClient";

export async function openAuthenticatedAttachment(attachment: {
  name?: string;
  url?: string;
  key?: string;
}) {
  if (!attachment?.key && attachment?.url && !attachment.url.startsWith("/api/")) {
    window.open(attachment.url, "_blank", "noopener,noreferrer");
    return;
  }

  // 7.2 Prefer short-lived pre-signed Spaces URL to offload download bandwidth from Node
  if (attachment.key) {
    try {
      const signedRes = await apiClient.get(
        `/tms/files/signed-url?key=${encodeURIComponent(attachment.key)}`
      );
      const data = unwrapResponse<{ url: string }>(signedRes);
      if (data?.url) {
        window.open(data.url, "_blank", "noopener,noreferrer");
        return;
      }
    } catch {
      // Fallback to authenticated blob download endpoint
    }
  }

  const endpoint = attachment.key
    ? `/tms/files/download?key=${encodeURIComponent(attachment.key)}`
    : attachment.url?.replace(/^\/api\/v1/, "");

  if (!endpoint) return;

  const response = await apiClient.get(endpoint, {
    responseType: "blob",
  });

  const blobUrl = URL.createObjectURL(response.data);
  window.open(blobUrl, "_blank", "noopener,noreferrer");
  setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
}
