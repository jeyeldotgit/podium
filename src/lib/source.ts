export async function extract(file: File) {
  if (file.size > 10_000_000) throw Error("Choose a file smaller than 10 MB.");
  let text = "";
  if (file.name.toLowerCase().endsWith(".pdf")) {
    const pdf = await import("pdfjs-dist");
    pdf.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
    const task = pdf.getDocument({ data: await file.arrayBuffer() });
    try {
      const doc = await task.promise;
      for (let i = 1; i <= doc.numPages && text.length <= 60000; i++) {
        const content = await (await doc.getPage(i)).getTextContent();
        text +=
          "\n[Page " +
          i +
          "] " +
          content.items
            .map((item) => ("str" in item ? item.str : ""))
            .join(" ");
      }
    } finally {
      await task.destroy();
    }
  } else if (/\.(txt|md)$/i.test(file.name)) text = await file.text();
  if (!text.replace(/\[Page \d+\]/g, "").trim())
    throw Error("Use a text-based PDF, TXT or Markdown file.");
  if (text.length > 60000)
    throw Error("Please choose an excerpt under 60,000 characters.");
  return { name: file.name, text };
}
