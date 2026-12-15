import { redirect } from "next/navigation";

export default function KataloglarRedirectPage() {
  redirect("/ayarlar?sekme=tanimlar");
}
