import { notFound } from "next/navigation";

/** There is no home page: people open a form by its link (/f/<id>), staff sign in at /login. */
export default function NoHomePage() {
  notFound();
}
