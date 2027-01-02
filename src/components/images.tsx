import { useEffect, useState } from "react";
import type { SlideElement } from "@/lib/deck";

function assetStore(id: string, file?: File) {
  return new Promise<Blob>((resolve, reject) => {
    const open = indexedDB.open("podium-images", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("assets");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction("assets", file ? "readwrite" : "readonly");
      const store = tx.objectStore("assets");
      const request = file ? store.put(file, id) : store.get(id);
      tx.oncomplete = () => {
        if (file || request.result) resolve(file || request.result);
        else reject(Error("Missing image"));
      };
      tx.onabort = () => reject(tx.error);
      db.close();
    };
  });
}
export async function importImage(
  file: File,
): Promise<Extract<SlideElement, { kind: "image" }>> {
  if (
    !["image/jpeg", "image/webp", "image/png"].includes(file.type) ||
    file.size > 10 * 1024 * 1024
  )
    throw Error("Choose a PNG, JPEG or WebP up to 10 MB.");
  const bitmap = await createImageBitmap(file).catch(() => {
    throw Error("Could not read this image.");
  });
  const ratio = ((bitmap.width / bitmap.height) * 9) / 16;
  bitmap.close();
  const width = Math.max(2, Math.min(40, 55 * ratio));
  const height = Math.max(2, Math.min(55, 40 / ratio));
  const asset = crypto.randomUUID();
  await assetStore(asset, file).catch(() => {
    throw Error("Could not save this image in browser storage.");
  });
  return {
    id: crypto.randomUUID(),
    kind: "image",
    asset,
    fit: "contain",
    height,
    box: { x: 50 - width / 2, y: 50 - height / 2, width },
  };
}
export function LocalImage({
  element,
}: {
  element: Extract<SlideElement, { kind: "image" }>;
}) {
  const [url, set] = useState<string>();
  useEffect(() => {
    let disposed = false;
    let src: string;
    assetStore(element.asset)
      .then((blob) => {
        if (!disposed) {
          src = URL.createObjectURL(blob);
          set(src);
        }
      })
      .catch(() => {
        if (!disposed) set("");
      });
    return () => {
      disposed = true;
      if (src) URL.revokeObjectURL(src);
    };
  }, [element.asset]);
  if (!url) return url === "" ? "Image unavailable" : null;
  // Object URLs are local to this browser and cannot use the Next image optimizer.
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      draggable={false}
      src={url}
      alt="Uploaded slide image"
      style={{
        display: "block",
        width: "100%",
        height: "100%",
        objectFit: element.fit,
      }}
    />
  );
}
