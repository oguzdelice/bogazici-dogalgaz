import { redirect } from "next/navigation";

export default async function DynamicModuleRedirectPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  if (slug === "sifre-degistirme") {
    redirect("/ayarlar");
  }

  redirect("/");
}
