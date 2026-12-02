import { notFound } from "next/navigation";
export function generateStaticParams() {
  return ["analyzer", "batch", "history", "learn", "settings"].map(
    (section) => ({ section }),
  );
}
export default async function Page({ params }) {
  const { section } = await params;
  if (!["analyzer", "batch", "history", "learn", "settings"].includes(section))
    notFound();
  return null;
}
