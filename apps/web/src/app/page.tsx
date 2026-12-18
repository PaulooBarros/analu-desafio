import { redirect } from "next/navigation";

// O app é só a agenda: a raiz leva direto para ela.
export default function HomePage() {
  redirect("/agenda");
}
