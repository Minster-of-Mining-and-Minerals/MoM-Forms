import "./[locale]/globals.css";
import { fontVariables } from "./fonts";
import NotFoundScreen from "@/components/layout/NotFoundScreen";

// Catches URLs outside the [locale] segment (e.g. a missing file).
// The root layout only passes children through, so this page renders its own <html>/<body>.
export default function RootNotFound() {
  return (
    <html lang="en" className={fontVariables}>
      <body className="font-sans antialiased">
        <NotFoundScreen />
      </body>
    </html>
  );
}
