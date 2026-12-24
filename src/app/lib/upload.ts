import { apiClient } from "./apiClient";
import { optimizeImageFile } from "./imageOptimization";

async function prepareUpload(file: File, category: string) {
  // Candidate photos are kept small: clear on a phone, light on the database.
  const small = category === "matrimonial-photo", logo = category === "business-logo", side = small ? 1280 : logo ? 1000 : 1920;
  if (file.size > 12 * 1024 * 1024) throw new Error("File must be 12 MB or smaller.");
  const isImage = ["image/jpeg", "image/png", "image/webp"].includes(file.type);
  const prepared = isImage ? await optimizeImageFile(file, { maxWidth: side, maxHeight: side, quality: small ? 0.8 : logo ? 0.92 : 0.86, keepClear: logo }) : file;
  if (prepared.size > 4 * 1024 * 1024) {
    throw new Error(isImage ? "Image is still larger than 4 MB after optimization. Please use a smaller source image." : "File must be 4 MB or smaller.");
  }
  return prepared;
}

export async function uploadFile(file: File, category = "document"): Promise<string> {
  const prepared = await prepareUpload(file, category);
  const formData = new FormData();
  formData.append("file", prepared);
  formData.append("category", category);
  const endpoint = category.startsWith("matrimonial-") ? "/matrimonial/private-upload" : "/upload";
  const result = await apiClient<{ url: string }>(endpoint, { method: "POST", body: formData });
  if (!result?.url) throw new Error("Upload completed without a file URL");
  return result.url;
}

export async function uploadPrivateMatrimonialFile(file: File, category: "matrimonial-photo" | "matrimonial-payment-proof" | "matrimonial-document"): Promise<string> {
  return uploadFile(file, category);
}
